/**
 * ACW DEV-ONLY MongoDB wire-protocol shim.
 * -------------------------------------------------------------
 * NOT FOR PRODUCTION. NOT A DATABASE.
 *
 * Why this exists: the Arena development sandbox cannot download MongoDB
 * server binaries (fastdl.mongodb.org and GitHub release assets are blocked),
 * so this small in-memory server speaks enough of the MongoDB wire protocol
 * (OP_MSG / OP_QUERY) for Mongoose to run end-to-end locally and in tests.
 *
 * - Query / aggregation semantics come from the `mingo` library.
 * - Unique indexes (incl. sparse / partialFilterExpression) are enforced.
 * - Multi-document transactions are emulated with snapshot + rollback so that
 *   abort semantics can be exercised. There is NO isolation between
 *   concurrent transactions.
 * - Data is persisted as Extended JSON to backend/.dev-data/ (gitignored).
 *
 * Production MUST use MongoDB Atlas or a real MongoDB replica set
 * (see docs/DEPLOYMENT.md). Set MONGODB_URI accordingly.
 */
import net from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BSON, EJSON, ObjectId, Long } from 'bson';
import { find as mingoFind, aggregate as mingoAggregate, update as mingoUpdate, Query } from 'mingo';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createShim({ port = 27018, host = '127.0.0.1', persistFile = null, quiet = false } = {}) {
  /** @type {Record<string, Record<string, {docs: any[], indexes: any[]}>>} */
  let dbs = {};
  const transactions = new Map(); // key -> snapshot (serialized)
  let connectionCounter = 0;
  let persistTimer = null;

  const log = (...a) => { if (!quiet) console.log('[mongo-shim]', ...a); };

  // ---------- persistence ----------
  function load() {
    if (!persistFile || !fs.existsSync(persistFile)) return;
    try {
      const raw = fs.readFileSync(persistFile, 'utf8');
      dbs = EJSON.parse(raw, { relaxed: false });
      log('loaded data from', persistFile);
    } catch (e) {
      console.error('[mongo-shim] failed to load persisted data:', e.message);
    }
  }
  function schedulePersist() {
    if (!persistFile) return;
    clearTimeout(persistTimer);
    persistTimer = setTimeout(() => {
      try {
        fs.mkdirSync(path.dirname(persistFile), { recursive: true });
        fs.writeFileSync(persistFile, EJSON.stringify(dbs, { relaxed: false }));
      } catch (e) {
        console.error('[mongo-shim] persist failed', e.message);
      }
    }, 150);
  }

  // ---------- helpers ----------
  function coll(db, name, create = true) {
    if (!dbs[db]) { if (!create) return null; dbs[db] = {}; }
    if (!dbs[db][name]) {
      if (!create) return null;
      dbs[db][name] = { docs: [], indexes: [{ v: 2, key: { _id: 1 }, name: '_id_' }] };
    }
    return dbs[db][name];
  }
  const clone = (doc) => BSON.deserialize(BSON.serialize(doc));
  const getPath = (doc, p) => p.split('.').reduce((o, k) => (o == null ? undefined : o[k]), doc);
  const keyString = (v) => EJSON.stringify(v === undefined ? null : v, { relaxed: false });

  function err(code, codeName, errmsg, extra = {}) {
    const e = new Error(errmsg);
    e.mongo = { ok: 0, code, codeName, errmsg, ...extra };
    return e;
  }

  function checkUnique(dbName, collName, c, candidate, ignoreId) {
    for (const idx of c.indexes) {
      if (!idx.unique && idx.name !== '_id_') continue;
      const fields = Object.keys(idx.key);
      if (idx.partialFilterExpression && !new Query(idx.partialFilterExpression).test(candidate)) continue;
      const vals = fields.map((f) => getPath(candidate, f));
      if (idx.sparse && vals.every((v) => v === undefined)) continue;
      const k = keyString(vals);
      for (const d of c.docs) {
        if (ignoreId !== undefined && keyString(d._id) === keyString(ignoreId)) continue;
        if (idx.partialFilterExpression && !new Query(idx.partialFilterExpression).test(d)) continue;
        const dv = fields.map((f) => getPath(d, f));
        if (idx.sparse && dv.every((v) => v === undefined)) continue;
        if (keyString(dv) === k) {
          const keyValue = Object.fromEntries(fields.map((f, i) => [f, vals[i] ?? null]));
          throw err(11000, 'DuplicateKey',
            `E11000 duplicate key error collection: ${dbName}.${collName} index: ${idx.name} dup key: ${EJSON.stringify(keyValue)}`,
            { keyPattern: idx.key, keyValue });
        }
      }
    }
  }

  function resolveLookups(dbName, pipeline) {
    return pipeline.map((stage) => {
      if (stage.$lookup) {
        const l = { ...stage.$lookup };
        if (typeof l.from === 'string') l.from = (coll(dbName, l.from, false)?.docs) || [];
        if (Array.isArray(l.pipeline)) l.pipeline = resolveLookups(dbName, l.pipeline);
        return { $lookup: l };
      }
      if (stage.$facet) {
        const f = {};
        for (const [k, v] of Object.entries(stage.$facet)) f[k] = resolveLookups(dbName, v);
        return { $facet: f };
      }
      if (stage.$unionWith) {
        const u = typeof stage.$unionWith === 'string' ? { coll: stage.$unionWith } : { ...stage.$unionWith };
        u.coll = (coll(dbName, u.coll, false)?.docs) || [];
        if (u.pipeline) u.pipeline = resolveLookups(dbName, u.pipeline);
        return { $unionWith: u };
      }
      return stage;
    });
  }

  const isOperatorUpdate = (u) => u && !Array.isArray(u) && Object.keys(u).some((k) => k.startsWith('$'));

  function applyUpdate(doc, u, arrayFilters) {
    if (Array.isArray(u)) {
      // pipeline update – supported subset ($set/$addFields/$unset)
      let out = doc;
      for (const st of u) out = mingoAggregate([out], [st])[0];
      return out;
    }
    if (!isOperatorUpdate(u)) {
      return { ...clone(u), _id: doc._id };
    }
    const mod = { ...u };
    delete mod.$setOnInsert;
    if (Object.keys(mod).length) mingoUpdate(doc, mod, arrayFilters, undefined, { cloneMode: 'deep' });
    return doc;
  }

  function buildUpsertDoc(q, u) {
    const base = {};
    // copy simple equality fields from the query
    for (const [k, v] of Object.entries(q || {})) {
      if (k.startsWith('$')) continue;
      if (v && typeof v === 'object' && !(v instanceof ObjectId) && !(v instanceof Date) && Object.keys(v).some((x) => x.startsWith('$'))) {
        if ('$eq' in v) setPath(base, k, v.$eq);
        continue;
      }
      setPath(base, k, v);
    }
    let doc = base;
    if (isOperatorUpdate(u)) {
      doc = applyUpdate(doc, u);
      if (u.$setOnInsert) mingoUpdate(doc, { $set: u.$setOnInsert }, undefined, undefined, { cloneMode: 'deep' });
    } else if (Array.isArray(u)) {
      doc = applyUpdate(doc, u);
    } else {
      doc = { ...clone(u) };
      if (base._id !== undefined && doc._id === undefined) doc._id = base._id;
    }
    if (doc._id === undefined) doc = { _id: new ObjectId(), ...doc };
    return doc;
  }
  function setPath(obj, p, v) {
    const parts = p.split('.');
    let o = obj;
    for (let i = 0; i < parts.length - 1; i++) { o[parts[i]] = o[parts[i]] ?? {}; o = o[parts[i]]; }
    o[parts[parts.length - 1]] = v;
  }

  function txKey(cmd) {
    if (!cmd.lsid || cmd.txnNumber === undefined) return null;
    const id = cmd.lsid.id;
    const hex = id && id.buffer ? Buffer.from(id.buffer).toString('hex') : keyString(id);
    return `${hex}:${cmd.txnNumber}`;
  }

  // ---------- command handlers ----------
  function handle(cmd, dbName) {
    const name = Object.keys(cmd)[0];
    const lname = name.toLowerCase();
    // transaction bookkeeping
    if (cmd.startTransaction) {
      const k = txKey(cmd);
      if (k) transactions.set(k, BSON.serialize({ d: dbs }));
    }

    switch (lname) {
      case 'hello':
      case 'ismaster': {
        const me = `${host}:${port}`;
        return {
          helloOk: true, ismaster: true, isWritablePrimary: true, setName: 'acw-dev-rs', setVersion: 1,
          hosts: [me], primary: me, me, secondary: false,
          // No topologyVersion: forces the driver to use polling heartbeats (streaming hello is not implemented).
          maxBsonObjectSize: 16777216, maxMessageSizeBytes: 48000000, maxWriteBatchSize: 100000,
          localTime: new Date(), logicalSessionTimeoutMinutes: 30, connectionId: ++connectionCounter,
          minWireVersion: 0, maxWireVersion: 21, readOnly: false,
          lastWrite: { opTime: { ts: new BSON.Timestamp({ t: Math.floor(Date.now() / 1000), i: 1 }), t: Long.fromNumber(1) }, lastWriteDate: new Date() },
          ok: 1,
        };
      }
      case 'ping': return { ok: 1 };
      case 'buildinfo': return { version: '7.0.0-acw-dev-shim', versionArray: [7, 0, 0, 0], gitVersion: 'shim', ok: 1 };
      case 'getparameter': return { featureCompatibilityVersion: { version: '7.0' }, ok: 1 };
      case 'hostinfo': return { system: { hostname: host }, ok: 1 };
      case 'serverstatus': return { host, version: '7.0.0-acw-dev-shim', ok: 1 };
      case 'whatsmyuri': return { you: '127.0.0.1:0', ok: 1 };
      case 'endsessions':
      case 'killcursors':
      case 'refreshsessions':
        return { ok: 1, cursorsKilled: [], cursorsNotFound: [], cursorsAlive: [], cursorsUnknown: [] };
      case 'committransaction': {
        const k = txKey(cmd); if (k) transactions.delete(k); schedulePersist(); return { ok: 1 };
      }
      case 'aborttransaction': {
        const k = txKey(cmd);
        if (k && transactions.has(k)) { dbs = BSON.deserialize(transactions.get(k)).d; transactions.delete(k); }
        return { ok: 1 };
      }
      case 'listdatabases':
        return { databases: Object.keys(dbs).map((n) => ({ name: n, sizeOnDisk: 0, empty: false })), totalSize: 0, ok: 1 };
      case 'listcollections': {
        const names = Object.keys(dbs[dbName] || {});
        const batch = names.map((n) => ({ name: n, type: 'collection', options: {}, info: { readOnly: false } }));
        const filtered = cmd.filter ? mingoFind(batch, cmd.filter).all() : batch;
        return { cursor: { id: Long.fromNumber(0), ns: `${dbName}.$cmd.listCollections`, firstBatch: filtered }, ok: 1 };
      }
      case 'create': coll(dbName, cmd[name]); schedulePersist(); return { ok: 1 };
      case 'drop': {
        if (dbs[dbName]?.[cmd[name]]) delete dbs[dbName][cmd[name]];
        else throw err(26, 'NamespaceNotFound', 'ns not found');
        schedulePersist(); return { ok: 1 };
      }
      case 'dropdatabase': delete dbs[dbName]; schedulePersist(); return { ok: 1 };
      case 'createindexes': {
        const c = coll(dbName, cmd[name]);
        for (const idx of cmd.indexes || []) {
          const existing = c.indexes.find((i) => i.name === idx.name);
          if (existing) continue;
          const spec = { v: 2, key: idx.key, name: idx.name };
          if (idx.unique) spec.unique = true;
          if (idx.sparse) spec.sparse = true;
          if (idx.partialFilterExpression) spec.partialFilterExpression = idx.partialFilterExpression;
          // validate existing docs against new unique index
          if (spec.unique) {
            const tmp = { docs: [], indexes: [spec] };
            for (const d of c.docs) { checkUnique(dbName, cmd[name], tmp, d); tmp.docs.push(d); }
          }
          c.indexes.push(spec);
        }
        schedulePersist();
        return { createdCollectionAutomatically: false, numIndexesBefore: 1, numIndexesAfter: c.indexes.length, ok: 1 };
      }
      case 'listindexes': {
        const c = coll(dbName, cmd[name], false);
        if (!c) throw err(26, 'NamespaceNotFound', `ns does not exist: ${dbName}.${cmd[name]}`);
        return { cursor: { id: Long.fromNumber(0), ns: `${dbName}.${cmd[name]}`, firstBatch: c.indexes }, ok: 1 };
      }
      case 'dropindexes': {
        const c = coll(dbName, cmd[name], false);
        if (c) c.indexes = cmd.index === '*' ? c.indexes.filter((i) => i.name === '_id_') : c.indexes.filter((i) => i.name !== cmd.index);
        schedulePersist(); return { ok: 1 };
      }
      case 'insert': {
        const c = coll(dbName, cmd[name]);
        const writeErrors = [];
        let n = 0;
        (cmd.documents || []).forEach((d, index) => {
          try {
            const doc = d._id === undefined ? { _id: new ObjectId(), ...d } : d;
            checkUnique(dbName, cmd[name], c, doc);
            c.docs.push(clone(doc));
            n++;
          } catch (e) {
            if (!e.mongo) throw e;
            writeErrors.push({ index, code: e.mongo.code, errmsg: e.mongo.errmsg, keyPattern: e.mongo.keyPattern, keyValue: e.mongo.keyValue });
            if (cmd.ordered !== false) throw Object.assign(new Error('stop'), { stop: { n, writeErrors, ok: 1 } });
          }
        });
        schedulePersist();
        const res = { n, ok: 1 };
        if (writeErrors.length) res.writeErrors = writeErrors;
        return res;
      }
      case 'find': {
        const c = coll(dbName, cmd[name], false);
        let docs = c ? c.docs : [];
        let cursor = mingoFind(docs, cmd.filter || {}, cmd.projection && Object.keys(cmd.projection).length ? cmd.projection : undefined);
        if (cmd.sort && Object.keys(cmd.sort).length) cursor = cursor.sort(cmd.sort);
        if (cmd.skip) cursor = cursor.skip(cmd.skip);
        const lim = cmd.limit ? Math.abs(Number(cmd.limit)) : 0;
        if (lim) cursor = cursor.limit(lim);
        const out = cursor.all().map(clone);
        return { cursor: { id: Long.fromNumber(0), ns: `${dbName}.${cmd[name]}`, firstBatch: out }, ok: 1 };
      }
      case 'getmore':
        return { cursor: { id: Long.fromNumber(0), ns: `${dbName}.${cmd.collection}`, nextBatch: [] }, ok: 1 };
      case 'count': {
        const c = coll(dbName, cmd[name], false);
        let r = mingoFind(c ? c.docs : [], cmd.query || {}).all();
        if (cmd.skip) r = r.slice(cmd.skip);
        if (cmd.limit) r = r.slice(0, cmd.limit);
        return { n: r.length, ok: 1 };
      }
      case 'distinct': {
        const c = coll(dbName, cmd[name], false);
        const r = mingoFind(c ? c.docs : [], cmd.query || {}).all();
        const seen = new Map();
        for (const d of r) {
          let v = getPath(d, cmd.key);
          const arr = Array.isArray(v) ? v : [v];
          for (const x of arr) if (x !== undefined) seen.set(keyString(x), x);
        }
        return { values: [...seen.values()], ok: 1 };
      }
      case 'aggregate': {
        const c = coll(dbName, cmd[name], false);
        const pipeline = resolveLookups(dbName, cmd.pipeline || []);
        const out = mingoAggregate(c ? c.docs : [], pipeline).map(clone);
        return { cursor: { id: Long.fromNumber(0), ns: `${dbName}.${cmd[name]}`, firstBatch: out }, ok: 1 };
      }
      case 'update': {
        const c = coll(dbName, cmd[name]);
        let n = 0, nModified = 0;
        const upserted = [];
        const writeErrors = [];
        (cmd.updates || []).forEach((spec, index) => {
          try {
            const matches = mingoFind(c.docs, spec.q || {}).all();
            const targets = spec.multi ? matches : matches.slice(0, 1);
            if (targets.length === 0 && spec.upsert) {
              const doc = buildUpsertDoc(spec.q, spec.u);
              checkUnique(dbName, cmd[name], c, doc);
              c.docs.push(clone(doc));
              n++; upserted.push({ index, _id: doc._id });
              return;
            }
            for (const t of targets) {
              const before = keyString(t);
              const working = clone(t);
              const updated = applyUpdate(working, spec.u, spec.arrayFilters);
              checkUnique(dbName, cmd[name], c, updated, t._id);
              const i = c.docs.indexOf(t);
              c.docs[i] = updated;
              n++;
              if (keyString(updated) !== before) nModified++;
            }
          } catch (e) {
            if (!e.mongo) throw e;
            writeErrors.push({ index, code: e.mongo.code, errmsg: e.mongo.errmsg, keyPattern: e.mongo.keyPattern, keyValue: e.mongo.keyValue });
          }
        });
        schedulePersist();
        const res = { n, nModified, ok: 1 };
        if (upserted.length) res.upserted = upserted;
        if (writeErrors.length) res.writeErrors = writeErrors;
        return res;
      }
      case 'delete': {
        const c = coll(dbName, cmd[name]);
        let n = 0;
        for (const spec of cmd.deletes || []) {
          const matches = mingoFind(c.docs, spec.q || {}).all();
          const targets = spec.limit === 1 ? matches.slice(0, 1) : matches;
          const set = new Set(targets);
          c.docs = c.docs.filter((d) => !set.has(d));
          n += targets.length;
        }
        schedulePersist();
        return { n, ok: 1 };
      }
      case 'findandmodify': {
        const c = coll(dbName, cmd[name]);
        let cursor = mingoFind(c.docs, cmd.query || {});
        if (cmd.sort && Object.keys(cmd.sort).length) cursor = cursor.sort(cmd.sort);
        const target = cursor.all()[0];
        const project = (d) => (d && cmd.fields && Object.keys(cmd.fields).length ? mingoFind([d], {}, cmd.fields).all()[0] : d);
        if (cmd.remove) {
          if (target) c.docs = c.docs.filter((d) => d !== target);
          schedulePersist();
          return { lastErrorObject: { n: target ? 1 : 0 }, value: target ? clone(project(target)) : null, ok: 1 };
        }
        if (!target) {
          if (!cmd.upsert) return { lastErrorObject: { n: 0, updatedExisting: false }, value: null, ok: 1 };
          const doc = buildUpsertDoc(cmd.query, cmd.update);
          checkUnique(dbName, cmd[name], c, doc);
          c.docs.push(clone(doc));
          schedulePersist();
          return { lastErrorObject: { n: 1, updatedExisting: false, upserted: doc._id }, value: cmd.new ? clone(project(doc)) : null, ok: 1 };
        }
        const before = clone(target);
        const updated = applyUpdate(clone(target), cmd.update, cmd.arrayFilters);
        checkUnique(dbName, cmd[name], c, updated, target._id);
        c.docs[c.docs.indexOf(target)] = updated;
        schedulePersist();
        return { lastErrorObject: { n: 1, updatedExisting: true }, value: clone(project(cmd.new ? updated : before)), ok: 1 };
      }
      case 'saslstart':
      case 'saslcontinue':
        throw err(18, 'AuthenticationFailed', 'Authentication is not supported by the ACW dev shim');
      default:
        throw err(59, 'CommandNotFound', `no such command: '${name}' (ACW dev shim)`);
    }
  }

  function run(cmd, dbName) {
    try {
      return handle(cmd, dbName);
    } catch (e) {
      if (e.stop) { schedulePersist(); return e.stop; }
      if (e.mongo) return e.mongo;
      console.error('[mongo-shim] internal error', e);
      return { ok: 0, code: 1, codeName: 'InternalError', errmsg: e.message };
    }
  }

  // ---------- wire protocol ----------
  function onMessage(socket, buf) {
    const requestID = buf.readInt32LE(4);
    const opCode = buf.readInt32LE(12);
    if (opCode === 2013) {
      const flagBits = buf.readUInt32LE(16);
      let end = buf.length;
      if (flagBits & 1) end -= 4; // checksum
      let off = 20;
      let body = null;
      const sequences = {};
      while (off < end) {
        const kind = buf[off]; off += 1;
        if (kind === 0) {
          const size = buf.readInt32LE(off);
          body = BSON.deserialize(buf.subarray(off, off + size), { promoteLongs: true, promoteValues: true });
          off += size;
        } else {
          const size = buf.readInt32LE(off);
          const secEnd = off + size;
          let p = off + 4;
          const zero = buf.indexOf(0, p);
          const ident = buf.toString('utf8', p, zero);
          p = zero + 1;
          const docs = [];
          while (p < secEnd) {
            const dsz = buf.readInt32LE(p);
            docs.push(BSON.deserialize(buf.subarray(p, p + dsz)));
            p += dsz;
          }
          sequences[ident] = docs;
          off = secEnd;
        }
      }
      Object.assign(body, sequences);
      const dbName = body.$db || 'admin';
      const res = run(body, dbName);
      if (flagBits & 2) return; // moreToCome
      const payload = BSON.serialize(res);
      const header = Buffer.alloc(21);
      const total = 21 + payload.length;
      header.writeInt32LE(total, 0);
      header.writeInt32LE(requestID + 1, 4);
      header.writeInt32LE(requestID, 8);
      header.writeInt32LE(2013, 12);
      header.writeUInt32LE(0, 16);
      header[20] = 0;
      socket.write(Buffer.concat([header, payload]));
    } else if (opCode === 2004) {
      // legacy OP_QUERY – used for the initial handshake
      let off = 20;
      const zero = buf.indexOf(0, off);
      const fullName = buf.toString('utf8', off, zero);
      off = zero + 1 + 8; // skip numberToSkip + numberToReturn
      const size = buf.readInt32LE(off);
      let q = BSON.deserialize(buf.subarray(off, off + size));
      if (q.$query) q = q.$query;
      const dbName = fullName.split('.')[0];
      const res = run(q, dbName);
      const payload = BSON.serialize(res);
      const header = Buffer.alloc(36);
      header.writeInt32LE(36 + payload.length, 0);
      header.writeInt32LE(requestID + 1, 4);
      header.writeInt32LE(requestID, 8);
      header.writeInt32LE(1, 12); // OP_REPLY
      header.writeInt32LE(0, 16); // responseFlags
      header.writeBigInt64LE(0n, 20); // cursorID
      header.writeInt32LE(0, 28); // startingFrom
      header.writeInt32LE(1, 32); // numberReturned
      socket.write(Buffer.concat([header, payload]));
    } else {
      console.error('[mongo-shim] unsupported opcode', opCode);
    }
  }

  const server = net.createServer((socket) => {
    let pending = Buffer.alloc(0);
    socket.on('data', (chunk) => {
      pending = Buffer.concat([pending, chunk]);
      while (pending.length >= 4) {
        const len = pending.readInt32LE(0);
        if (pending.length < len) break;
        const msg = pending.subarray(0, len);
        pending = pending.subarray(len);
        try { onMessage(socket, msg); } catch (e) { console.error('[mongo-shim] message error', e); }
      }
    });
    socket.on('error', () => {});
  });

  return {
    start() {
      load();
      return new Promise((resolve) => server.listen(port, host, () => { log(`listening on mongodb://${host}:${port} (DEV ONLY)`); resolve(); }));
    },
    stop() {
      return new Promise((resolve) => server.close(() => resolve()));
    },
    reset() { dbs = {}; transactions.clear(); },
    uri(db = 'acw') { return `mongodb://${host}:${port}/${db}?directConnection=true`; },
  };
}

// Run directly: `npm run dev:db`
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.SHIM_PORT || 27018);
  const persistFile = path.resolve(__dirname, '../../../.dev-data/acw-dev-db.json');
  const shim = createShim({ port, persistFile });
  shim.start();
  console.log('[mongo-shim] WARNING: development shim only. Use MongoDB Atlas / a replica set in production.');
}

import { Building2, ClipboardCheck, DraftingCompass, Hammer, HardHat, Home, Layers, Package, PencilRuler, Ruler, Wrench } from 'lucide-react';

const MAP = { Building2, ClipboardCheck, DraftingCompass, Hammer, HardHat, Home, Layers, Package, PencilRuler, Ruler, Wrench };
export const ServiceIcon = ({ name, ...p }) => { const I = MAP[name] || Building2; return <I aria-hidden {...p} />; };

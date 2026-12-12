import React, { useEffect, useState } from 'react';
import { Package } from 'lucide-react';
import './materialImage.css';

// Sample imagery is explicitly associated with a record; unknown materials do not
// get a misleading image guessed from their name or category.
export default function MaterialImage({ material, large = false }) {
  const [url, setUrl] = useState('');
  const file = material?.attachment;
  useEffect(() => {
    if (!file || !file.type?.startsWith('image/') || typeof URL.createObjectURL !== 'function') { setUrl(''); return; }
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);
  const source = file ? url : material?.sampleImage;
  return <span className={`material-image ${large ? 'material-image-large' : ''}`} title={file ? 'Temporary session image' : source ? 'AI-generated example image' : 'No image available'}>
    {source ? <img src={source} alt={file ? `Session image for ${material?.name || 'material'}` : `AI-generated example of ${material?.name || 'material'}`} loading="lazy"/> : <span className="material-image-placeholder" aria-label="No material image available"><Package size={large ? 30 : 19}/></span>}
  </span>;
}
export function MaterialName({material, fallback = 'Unavailable material'}) {
  return <span className="material-name"><MaterialImage material={material}/><span>{material?.name || fallback}{material?.sampleImage && !material?.attachment && <small>Example image</small>}{material?.attachment && <small>Session image</small>}</span></span>;
}

export const QUALITY_PRESETS = Object.freeze({
  low: Object.freeze({ id:"low", renderScale:0.72, maxWidth:640, maxHeight:360, maxPixels:1200000, shadowMap:512, shadows:false, farLod:42, particles:0.45, textureScale:0.667, textureMaxDimension:1280, postEffects:false, postAmount:0, antialias:false }),
  medium: Object.freeze({ id:"medium", renderScale:0.9, maxWidth:720, maxHeight:405, maxPixels:2000000, shadowMap:1024, shadows:true, farLod:68, particles:0.75, textureScale:0.667, textureMaxDimension:1280, postEffects:false, postAmount:0, antialias:false }),
  high: Object.freeze({ id:"high", renderScale:1, maxWidth:960, maxHeight:540, maxPixels:2000000, shadowMap:2048, shadows:true, farLod:95, particles:1, textureScale:1, textureMaxDimension:1920, postEffects:true, postAmount:1, antialias:true })
});
export function getQuality(id) { return QUALITY_PRESETS[id] || QUALITY_PRESETS.low; }
export function getRenderSize(width,height,preset,deviceRatio=1) {
  const q=getQuality(preset);
  const safeRatio=deviceRatio>1?1:Math.max(0.5,deviceRatio||1);
  const ratio=safeRatio*q.renderScale;
  const pixelCap=Math.sqrt(q.maxPixels/Math.max(1,width*height));
  const widthCap=q.maxWidth/Math.max(1,width);
  const heightCap=q.maxHeight/Math.max(1,height);
  const pixelRatio=Math.min(ratio,pixelCap,widthCap,heightCap);
  return { width:Math.max(1,Math.floor(width*pixelRatio)), height:Math.max(1,Math.floor(height*pixelRatio)), pixelRatio };
}

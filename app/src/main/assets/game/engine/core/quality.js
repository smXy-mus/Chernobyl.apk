export const QUALITY_PRESETS = Object.freeze({
  low: Object.freeze({ id:"low", renderScale:1, maxWidth:1280, maxHeight:720, maxPixels:921600, shadowMap:512, shadows:false, farLod:42, particles:0.45, textureScale:0.667, textureMaxDimension:1280, postEffects:false, postAmount:0, antialias:false }),
  medium: Object.freeze({ id:"medium", renderScale:1, maxWidth:1280, maxHeight:720, maxPixels:921600, shadowMap:1024, shadows:true, farLod:68, particles:0.75, textureScale:0.667, textureMaxDimension:1280, postEffects:false, postAmount:0, antialias:false }),
  high: Object.freeze({ id:"high", renderScale:1, maxWidth:1920, maxHeight:1080, maxPixels:2073600, shadowMap:2048, shadows:true, farLod:95, particles:1, textureScale:1, textureMaxDimension:1920, postEffects:true, postAmount:1, antialias:true })
});
export function getQuality(id) { return QUALITY_PRESETS[id] || QUALITY_PRESETS.low; }
export function getRenderSize(width,height,preset,deviceRatio=1,pixelRatioSetting=1) {
  const q=getQuality(preset);
  const sourceWidth=Math.max(1,Number(width)||1),sourceHeight=Math.max(1,Number(height)||1);
  const requestedRatio=Number(deviceRatio),requestedSetting=Number(pixelRatioSetting);
  const safeRatio=Number.isFinite(requestedRatio)?Math.max(0.5,Math.min(3,requestedRatio)):1;
  const settingRatio=Number.isFinite(requestedSetting)?Math.max(0.5,Math.min(2,requestedSetting)):1;
  const ratio=safeRatio*settingRatio*q.renderScale;
  const pixelCap=Math.sqrt(q.maxPixels/(sourceWidth*sourceHeight));
  const widthCap=q.maxWidth/sourceWidth;
  const heightCap=q.maxHeight/sourceHeight;
  const pixelRatio=Math.min(ratio,pixelCap,widthCap,heightCap);
  return { width:Math.max(1,Math.floor(sourceWidth*pixelRatio)), height:Math.max(1,Math.floor(sourceHeight*pixelRatio)), pixelRatio };
}

Three.js r160 module build and local loader dependencies are prepared here.

From the repository root, run:
bash scripts/download-three-addons.sh

The script downloads three.module.js, KTX2Loader + Basis transcoder, GLTFLoader, DRACOLoader, MeshoptDecoder, and their helper files into this directory. These files are packaged in the APK. No CDN is contacted at runtime.

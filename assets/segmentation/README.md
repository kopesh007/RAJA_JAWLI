# Local garment cutout model

The showroom runs U²-Net's small foreground model on the local CPU. There is no network fallback. Source photos sent to the local Admin cutout endpoint are processed in memory.

- [U²-Net by Xuebin Qin and collaborators](https://github.com/xuebinqin/U-2-Net) · see the included [license](LICENSE).
- [U2NetP ONNX weights distributed by rembg](https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx).
- [Upstream input normalization and download checksum](https://github.com/danielgatis/rembg/blob/main/rembg/sessions/u2netp.py).
- The SHA-256 digest of the bundled file is `309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8`.

The model accepts a 320 × 320 RGB input. Its first output is a foreground probability map. The editor resamples that map onto the original image and retains the garment proportions. The model does not classify garment type or estimate clothing size.

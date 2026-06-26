# Depth Snapshot Lab

A creative educational browser app inspired by the Depth Anything V3 TensorRT ROS 2 node screenshot.

Open it, take or upload a photo, and see how a single RGB image can become:

1. an input camera frame,
2. an estimated depth image, and
3. a pseudo point cloud similar to a ROS `sensor_msgs/PointCloud2` visualization.

## Important note

This app is an educational browser simulation. It does **not** run Depth Anything V3 or TensorRT in the browser. Instead, it uses fast image heuristics — vertical position, edges, contrast, and color structure — to mimic depth outputs so people can understand what the real ROS 2/TensorRT pipeline produces.

The real pipeline referenced by the screenshot is:

```text
camera image + camera info
  -> Depth Anything V3 neural network
  -> TensorRT optimized GPU inference
  -> metric depth image
  -> PointCloud2 point cloud
```

## Local development

```bash
npm install
npm run dev
```

## Verification

```bash
npm run build
npm run lint
```

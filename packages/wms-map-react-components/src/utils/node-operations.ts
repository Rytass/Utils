import { Node } from '@xyflow/react';

export interface CopyNodeOptions {
  currentNode: Node;
  offsetPercentage?: number;
  nodeType: 'rectangleNode' | 'pathNode' | 'imageNode';
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: any;
}

/**
 * Calculate offset position for copied node
 */
export const calculateCopyOffset = (
  width: number,
  height: number,
  offsetPercentage: number = 0.25,
): { offsetX: number; offsetY: number } => {
  return {
    offsetX: width * offsetPercentage,
    offsetY: height * offsetPercentage,
  };
};

let lastCopyStamp = 0;

/** 一次複製多個節點會落在同一毫秒，時間戳需嚴格遞增才不會產生重複的節點 id。 */
const nextCopyStamp = (): number => {
  lastCopyStamp = Math.max(Date.now(), lastCopyStamp + 1);

  return lastCopyStamp;
};

/**
 * Create a copy of a rectangle node
 */
export const createRectangleCopy = (options: CopyNodeOptions): Node => {
  const { currentNode, offsetPercentage = 0.25, data } = options;
  const { offsetX, offsetY } = calculateCopyOffset(data.width, data.height, offsetPercentage);

  return {
    id: `rectangle-${nextCopyStamp()}`,
    type: 'rectangleNode',
    position: {
      x: currentNode.position.x + offsetX,
      y: currentNode.position.y + offsetY,
    },
    data: {
      width: data.width,
      height: data.height,
      color: data.color,
      label: data.label,
    },
  };
};

/**
 * Create a copy of a path node
 */
export const createPathCopy = (options: CopyNodeOptions): Node => {
  const { currentNode, offsetPercentage = 0.25, data } = options;

  // Calculate path bounds
  const xs = data.points.map((p: { x: number; y: number }) => p.x);
  const ys = data.points.map((p: { x: number; y: number }) => p.y);
  const bounds = {
    minX: Math.min(...xs),
    minY: Math.min(...ys),
    maxX: Math.max(...xs),
    maxY: Math.max(...ys),
  };

  const pathWidth = Math.max(bounds.maxX - bounds.minX, 10);
  const pathHeight = Math.max(bounds.maxY - bounds.minY, 10);
  const { offsetX, offsetY } = calculateCopyOffset(pathWidth, pathHeight, offsetPercentage);

  return {
    id: `path-${nextCopyStamp()}`,
    type: 'pathNode',
    position: {
      x: currentNode.position.x + offsetX,
      y: currentNode.position.y + offsetY,
    },
    data: {
      points: data.points,
      color: data.color,
      strokeWidth: data.strokeWidth,
      label: data.label,
    },
  };
};

/**
 * Create a copy of an image node
 */
export const createImageCopy = (options: CopyNodeOptions): Node => {
  const { currentNode, offsetPercentage = 0.25, data } = options;
  const { offsetX, offsetY } = calculateCopyOffset(data.width, data.height, offsetPercentage);

  return {
    id: `image-${nextCopyStamp()}`,
    type: 'imageNode',
    position: {
      x: currentNode.position.x + offsetX,
      y: currentNode.position.y + offsetY,
    },
    data: {
      imageUrl: data.imageUrl,
      width: data.width,
      height: data.height,
      fileName: data.fileName,
      originalWidth: data.originalWidth,
      originalHeight: data.originalHeight,
    },
  };
};

/**
 * @jest-environment jsdom
 */
import React, { act, FC } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { Node, NodeProps, OnSelectionChangeParams, ReactFlowProvider } from '@xyflow/react';
import WMSMapContent from '../src/components/modal/wms-map-content';
import PathNode from '../src/components/nodes/path-node';
import { useRangeLabelTones } from '../src/hooks/use-range-label-tones';
import { createImageCopy, createPathCopy, createRectangleCopy } from '../src/utils/node-operations';
import { DrawingMode, EditMode, ViewMode } from '../src/typings';

type CanvasStubProps = {
  nodes: Node[];
  onSelectionChange: (params: OnSelectionChangeParams) => void;
};

type ToolbarStubProps = {
  onUndo: () => void;
  onRedo: () => void;
};

let canvas: CanvasStubProps;
let toolbar: ToolbarStubProps;

jest.mock('../src/components/canvas/react-flow-canvas', () => ({
  __esModule: true,
  default: (props: CanvasStubProps): null => {
    canvas = props;

    return null;
  },
}));

jest.mock('../src/components/ui/toolbar', () => ({
  __esModule: true,
  default: (props: ToolbarStubProps): null => {
    toolbar = props;

    return null;
  },
}));

jest.mock('../src/components/breadcrumb/breadcrumb', () => ({ __esModule: true, default: (): null => null }));
jest.mock('../src/components/ui/view-mode-toolbar', () => ({ __esModule: true, default: (): null => null }));
jest.mock('../src/components/ui/context-menu', () => ({ __esModule: true, default: (): null => null }));
jest.mock('../src/components/nodes/path-node.module.scss', () => ({}), { virtual: true });
jest.mock('../src/components/nodes/range-label.module.scss', () => ({}), { virtual: true });

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let consoleLog: jest.SpyInstance;

beforeEach(() => {
  consoleLog = jest.spyOn(console, 'log').mockImplementation(() => {});
  root = createRoot(document.createElement('div'));
});

afterEach(() => {
  act(() => root.unmount());
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const rectangle: Node = {
  id: 'rectangle-1',
  type: 'rectangleNode',
  position: { x: 0, y: 0 },
  data: { width: 100, height: 50, color: '#ff0000', label: 'A' },
};

describe('node copies', () => {
  it('should get distinct ids when created within the same millisecond', () => {
    jest.spyOn(Date, 'now').mockReturnValue(1_700_000_000_000);

    const data = { width: 10, height: 10, points: [{ x: 0, y: 0 }] };
    const ids = [createRectangleCopy, createPathCopy, createImageCopy].flatMap(create =>
      [0, 1, 2].map(() => create({ currentNode: rectangle, nodeType: 'rectangleNode', data }).id),
    );

    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('WMSMapContent copy and paste history', () => {
  const tick = (): Promise<void> =>
    act(async () => {
      await jest.advanceTimersByTimeAsync(500);
    });

  it('should restore the pasted nodes on redo', async () => {
    jest.useFakeTimers();

    const initialNodes = [rectangle];
    const initialEdges: never[] = [];
    const noop = (): void => {};

    act(() =>
      root.render(
        <ReactFlowProvider>
          <WMSMapContent
            editMode={EditMode.LAYER}
            drawingMode={DrawingMode.NONE}
            viewMode={ViewMode.EDIT}
            selectedColor="#ff0000"
            initialNodes={initialNodes}
            initialEdges={initialEdges}
            onEditModeChange={noop}
            onToggleRectangleTool={noop}
            onTogglePenTool={noop}
            onColorChange={noop}
          />
        </ReactFlowProvider>,
      ),
    );

    await tick();

    act(() => canvas.onSelectionChange({ nodes: [canvas.nodes[0]], edges: [] }));
    act(() => void document.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', metaKey: true })));
    await tick();

    expect(canvas.nodes).toHaveLength(2);

    act(() => toolbar.onUndo());
    await tick();

    expect(canvas.nodes).toHaveLength(1);

    act(() => toolbar.onRedo());
    await tick();

    expect(canvas.nodes).toHaveLength(2);
  });
});

describe('background sample cache', () => {
  it('should evict old images instead of keeping every url', () => {
    const requested: string[] = [];

    jest.spyOn(window, 'Image').mockImplementation(
      () =>
        ({
          set src(url: string) {
            requested.push(url);
          },
        }) as unknown as HTMLImageElement,
    );

    const Probe: FC<{ url: string }> = ({ url }) => {
      useRangeLabelTones(
        [{ id: 'image-1', type: 'imageNode', position: { x: 0, y: 0 }, data: { imageUrl: url, width: 1, height: 1 } }],
        1,
      );

      return null;
    };

    const show = (url: string): void => act(() => root.render(<Probe url={url} />));

    show('map-0');
    show('map-1');
    show('map-0');

    expect(requested).toEqual(['map-0', 'map-1']);

    Array.from({ length: 40 }, (_, index) => `signed-${index}`).forEach(show);
    show('map-0');

    expect(requested.filter(url => url === 'map-0')).toHaveLength(2);
  });
});

describe('PathNode', () => {
  it('should not write to the console while rendering', () => {
    const props = {
      id: 'path-1',
      data: {
        points: [
          { x: 0, y: 0 },
          { x: 10, y: 10 },
        ],
      },
      editMode: EditMode.LAYER,
      viewMode: ViewMode.EDIT,
    } as unknown as NodeProps & { editMode: EditMode; viewMode: ViewMode };

    act(() =>
      root.render(
        <ReactFlowProvider>
          <PathNode {...props} />
        </ReactFlowProvider>,
      ),
    );

    expect(consoleLog).not.toHaveBeenCalled();
  });
});

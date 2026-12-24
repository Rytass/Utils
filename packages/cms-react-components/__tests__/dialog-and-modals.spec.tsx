/**
 * @jest-environment jsdom
 */
import React, { act, ReactNode } from 'react';
import { createRoot, Root } from 'react-dom/client';
import DialogProvider from '../src/components/dialog/DialogProvider';
import { useDialog } from '../src/components/dialog/useDialog';
import { RejectModal } from '../src/components/cms-modals/RejectModal';
import { DialogHookValue } from '../src/components/dialog/typing';

type ModalStubProps = {
  open: boolean;
  title: string;
  children?: ReactNode;
  onConfirm: () => unknown;
  confirmButtonProps?: { disabled?: boolean; loading?: boolean };
};

let modalProps: ModalStubProps;

jest.mock('@mezzanine-ui/react', () => ({
  Modal: (props: ModalStubProps): ReactNode => {
    modalProps = props;

    return props.open ? <div>{props.children}</div> : null;
  },
  Typography: (): null => null,
  cx: (): string => '',
}));

jest.mock('../src/components/cms-fields/Textarea', () => ({ Textarea: (): null => null }));
jest.mock('../src/components/dialog/index.module.scss', () => ({}), { virtual: true });
jest.mock('../src/components/cms-modals/RejectModal/index.module.scss', () => ({}), { virtual: true });

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;

beforeEach(() => {
  root = createRoot(document.createElement('div'));
});

afterEach(() => {
  act(() => root.unmount());
  jest.useRealTimers();
});

describe('DialogProvider', () => {
  let dialog: DialogHookValue;

  const Consumer = (): null => {
    dialog = useDialog();

    return null;
  };

  const mount = (): void => {
    act(() =>
      root.render(
        <DialogProvider>
          <Consumer />
        </DialogProvider>,
      ),
    );
  };

  it('should keep a dialog opened while the previous one is closing', async () => {
    jest.useFakeTimers();
    mount();

    act(() => void dialog.openDialog({ title: 'first' }));
    act(() => dialog.closeDialog());
    act(() => void dialog.openDialog({ title: 'second' }));
    await act(async () => {
      await jest.advanceTimersByTimeAsync(300);
    });

    expect(modalProps.open).toBe(true);
    expect(modalProps.title).toBe('second');
  });

  it('should clear the pending reset timer on unmount', () => {
    jest.useFakeTimers();
    mount();

    act(() => void dialog.openDialog({ title: 'first' }));
    act(() => dialog.closeDialog());
    act(() => root.unmount());

    expect(jest.getTimerCount()).toBe(0);
  });
});

describe('RejectModal', () => {
  it('should stop loading and stay open when the callback rejects', async () => {
    const closeModal = jest.fn();

    act(() =>
      root.render(<RejectModal open closeModal={closeModal} onReject={() => Promise.reject(new Error('offline'))} />),
    );

    await act(async () => {
      await expect(modalProps.onConfirm()).rejects.toThrow('offline');
    });

    expect(modalProps.confirmButtonProps?.loading).toBe(false);
    expect(closeModal).not.toHaveBeenCalled();
  });
});

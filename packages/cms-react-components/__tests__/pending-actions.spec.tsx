/**
 * @jest-environment jsdom
 */
import React, { act, ReactNode } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { DeleteWithdrawModal, DeleteWithdrawModalRadio } from '../src/components/cms-modals/DeleteWithdrawModal';
import { VerifyReleaseModal, VerifyReleaseModalRadio } from '../src/components/cms-modals/VerifyReleaseModal';
import FormActionsFooter from '../src/components/StandardCMSFormActions/FormActionsFooter';
import Table from '../src/components/StandardCMSTable/Table';
import { ArticleStage, ArticlesPermissions, ArticleTableActions } from '../src/typings';

type ModalStubProps = {
  onConfirm: () => unknown;
  confirmButtonProps?: { loading?: boolean };
};

type ButtonStubProps = {
  children?: ReactNode;
  loading?: boolean;
  onClick?: () => Promise<void>;
};

type Column = { render?: (source: { id: string }) => ReactNode };

let modalProps: ModalStubProps;
let buttons: ButtonStubProps[];
let tableColumns: Column[];

jest.mock('@mezzanine-ui/react', () => ({
  Modal: (props: ModalStubProps): null => {
    modalProps = props;

    return null;
  },
  Button: (props: ButtonStubProps): ReactNode => {
    buttons.push(props);

    return <button>{props.children}</button>;
  },
  Table: (props: { columns: Column[] }): null => {
    tableColumns = props.columns;

    return null;
  },
  Typography: (): null => null,
  RadioGroup: (): null => null,
  Radio: (): null => null,
  DateTimePicker: (): null => null,
  cx: (): string => '',
}));

jest.mock('../src/components/cms-fields/Textarea', () => ({ Textarea: (): null => null }));
jest.mock('../src/components/cms-modals/LogsModal', () => ({ LogsModal: (): null => null }));
jest.mock('../src/icons/version-log', () => ({ VersionLog: {} }));
jest.mock('../src/components/StandardCMSTable/hooks/useTableEvents', () => {
  const handler = (): (() => void) => () => {};

  const events = {
    onView: handler,
    onVerifyRelease: handler,
    onWithdraw: handler,
    onSubmit: handler,
    onPutBack: handler,
    onDelete: handler,
    onDeleteWithdraw: handler,
  };

  return { useTableEvents: (): typeof events => events };
});

jest.mock('../src/components/StandardCMSFormActions/hooks/useLeaveButton', () => ({
  useLeaveButton: (): { text: string } => ({ text: 'leave' }),
}));

jest.mock('../src/components/StandardCMSFormActions/hooks/useActionButton', () => ({
  useActionButton: (): { text: string } => ({ text: 'action' }),
}));

jest.mock('../src/components/StandardCMSFormActions/hooks/useSubmitButton', () => ({
  useSubmitButton: (): { text: string } => ({ text: '' }),
}));

jest.mock('../src/components/cms-modals/DeleteWithdrawModal/index.module.scss', () => ({}), { virtual: true });
jest.mock('../src/components/cms-modals/VerifyReleaseModal/index.module.scss', () => ({}), { virtual: true });
jest.mock('../src/components/StandardCMSFormActions/index.module.scss', () => ({}), { virtual: true });
jest.mock('../src/components/StandardCMSTable/index.module.scss', () => ({}), { virtual: true });

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;

beforeEach(() => {
  buttons = [];
  root = createRoot(document.createElement('div'));
});

afterEach(() => {
  act(() => root.unmount());
  jest.restoreAllMocks();
});

const offline = (): Promise<never> => Promise.reject(new Error('offline'));

const confirmAndExpectRecovery = async (closeModal: jest.Mock): Promise<void> => {
  await act(async () => {
    await expect(modalProps.onConfirm()).rejects.toThrow('offline');
  });

  expect(modalProps.confirmButtonProps?.loading).toBe(false);
  expect(closeModal).not.toHaveBeenCalled();
};

describe('modals with a failing callback', () => {
  it.each([DeleteWithdrawModalRadio.Delete, DeleteWithdrawModalRadio.Withdraw])(
    'should stop loading after %s fails',
    async radio => {
      const closeModal = jest.fn();

      act(() =>
        root.render(
          <DeleteWithdrawModal
            open
            closeModal={closeModal}
            defaultRadioValue={radio}
            onDelete={offline}
            onWithdraw={offline}
          />,
        ),
      );

      await confirmAndExpectRecovery(closeModal);
    },
  );

  it.each([VerifyReleaseModalRadio.Now, VerifyReleaseModalRadio.Approve])(
    'should stop loading after verify action %s fails',
    async radio => {
      const closeModal = jest.fn();

      act(() =>
        root.render(
          <VerifyReleaseModal
            open
            title="verify"
            closeModal={closeModal}
            defaultRadioValue={radio}
            onRelease={offline}
            onApprove={offline}
          />,
        ),
      );

      await confirmAndExpectRecovery(closeModal);
    },
  );
});

describe('FormActionsFooter', () => {
  it('should stop loading when the action fails', async () => {
    const methods = { watch: (): object => ({}), formState: { isSubmitting: false, isDirty: false } };
    const props = { methods, onAction: offline, actionsEvents: {}, userPermissions: [] } as unknown as Parameters<
      typeof FormActionsFooter
    >[0];

    act(() => root.render(<FormActionsFooter {...props} />));

    const action = buttons.find(button => button.children === 'action');

    await act(async () => {
      await expect(action?.onClick?.()).rejects.toThrow('offline');
    });

    expect(buttons.filter(button => button.children === 'action').at(-1)?.loading).toBe(false);
  });
});

describe('StandardCMSTable', () => {
  const props = {
    currentStage: ArticleStage.DRAFT,
    userPermissions: Object.values(ArticlesPermissions),
    actionsEvents: {},
    actions: { [ArticleStage.DRAFT]: [ArticleTableActions.Update, ArticleTableActions.Delete] },
    dataSource: [{ id: '1' }],
    columns: [],
  };

  it('should keep the columns reference across renders', () => {
    act(() => root.render(<Table {...props} />));

    const first = tableColumns;

    act(() => root.render(<Table {...props} />));

    expect(tableColumns).toBe(first);
  });

  it('should render row actions without missing key warnings', () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});

    act(() => root.render(<Table {...props} />));
    act(() => root.render(<>{tableColumns[0].render?.({ id: '1' })}</>));

    expect(consoleError).not.toHaveBeenCalled();
  });
});

import React, { ReactNode, useState, useMemo } from 'react';
import { Modal, Typography, RadioGroup, Radio } from '@mezzanine-ui/react';
import classes from './index.module.scss';

export enum DeleteWithdrawModalRadio {
  Delete = 'Delete',
  Withdraw = 'Withdraw',
}

export interface DeleteWithdrawModalProps {
  showStatusTypeIcon?: boolean;
  defaultRadioValue: DeleteWithdrawModalRadio;
  withDelete?: boolean;
  withWithdraw?: boolean;
  onDelete: () => Promise<void>;
  onWithdraw: () => Promise<void>;
}

type DeleteWithdrawModalWithOpenProps = DeleteWithdrawModalProps & {
  open: boolean;
  closeModal: VoidFunction;
};

const DeleteWithdrawModal = ({
  open,
  closeModal,
  showStatusTypeIcon = false,
  defaultRadioValue,
  withDelete,
  withWithdraw,
  onDelete,
  onWithdraw,
}: DeleteWithdrawModalWithOpenProps): ReactNode => {
  const [acting, setActing] = useState<boolean>(false);

  const [currentRadioValue, setCurrentRadioValue] = useState<DeleteWithdrawModalRadio>(defaultRadioValue);

  const onConfirm = useMemo(() => {
    switch (currentRadioValue) {
      case DeleteWithdrawModalRadio.Delete:
        return async (): Promise<void> => {
          setActing(true);

          try {
            await onDelete();
          } finally {
            setActing(false);
          }

          closeModal();
        };

      case DeleteWithdrawModalRadio.Withdraw:
        return async (): Promise<void> => {
          setActing(true);

          try {
            await onWithdraw();
          } finally {
            setActing(false);
          }

          closeModal();
        };

      default:
        return (): void => {
          closeModal();
        };
    }
  }, [closeModal, currentRadioValue, onDelete, onWithdraw]);

  return (
    <Modal
      open={open}
      modalType="standard"
      title="移除文章"
      titleAlign="left"
      showStatusTypeIcon={showStatusTypeIcon}
      cancelText="取消"
      confirmText="移除文章"
      cancelButtonProps={{
        type: 'button',
        variant: 'base-secondary',
      }}
      confirmButtonProps={{
        type: 'button',
        variant: 'destructive-primary',
        disabled: acting,
        loading: acting,
      }}
      onCancel={closeModal}
      onConfirm={onConfirm}
      showModalHeader
      showModalFooter
    >
      <div className={classes.modalBody}>
        <Typography variant="body" color="text-neutral">
          將已發佈文章從前台移除，請確認是否執行此操作。
        </Typography>
        <RadioGroup
          size="main"
          value={currentRadioValue}
          className={classes.radioGroup}
          onChange={e => {
            setCurrentRadioValue(e.target.value as DeleteWithdrawModalRadio);
          }}
        >
          {withWithdraw && <Radio value={DeleteWithdrawModalRadio.Withdraw}>將文章移至可發佈區</Radio>}
          {withDelete && <Radio value={DeleteWithdrawModalRadio.Delete}>永久刪除文章，此操作無法還原。</Radio>}
        </RadioGroup>
      </div>
    </Modal>
  );
};

export { DeleteWithdrawModal };

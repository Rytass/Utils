import React, { ReactNode, useState, useMemo } from 'react';
import dayjs from 'dayjs';
import { Modal, Typography, RadioGroup, Radio, DateTimePicker } from '@mezzanine-ui/react';
import { Textarea } from '../../cms-fields/Textarea';
import classes from './index.module.scss';

export enum VerifyReleaseModalRadio {
  Now = 'Now',
  Schedule = 'Schedule',
  Approve = 'Approve',
  Reject = 'Reject',
}

export interface VerifyReleaseModalProps {
  title: string;
  showStatusTypeIcon?: boolean;
  defaultRadioValue?: VerifyReleaseModalRadio;
  withApprove?: boolean;
  withReject?: boolean;
  onRelease: (releasedAt: string) => Promise<void>;
  onApprove?: () => Promise<void>;
  onReject?: (reason: string) => Promise<void>;
}

type VerifyReleaseModalWithOpenProps = VerifyReleaseModalProps & {
  open: boolean;
  closeModal: VoidFunction;
};

const VerifyReleaseModal = ({
  open,
  closeModal,
  title,
  showStatusTypeIcon = false,
  defaultRadioValue = VerifyReleaseModalRadio.Now,
  withApprove = false,
  withReject = false,
  onRelease,
  onApprove,
  onReject,
}: VerifyReleaseModalWithOpenProps): ReactNode => {
  const [acting, setActing] = useState<boolean>(false);

  const [currentRadioValue, setCurrentRadioValue] = useState<VerifyReleaseModalRadio>(defaultRadioValue);

  const [releasedAt, setReleasedAt] = useState<string>('');
  const [rejectReason, setRejectReason] = useState<string>('');

  const confirmText = useMemo(() => {
    switch (currentRadioValue) {
      case VerifyReleaseModalRadio.Now:
        return '立即發佈';

      case VerifyReleaseModalRadio.Schedule:
        return '預約發佈';

      case VerifyReleaseModalRadio.Approve:
        return '即刻通過';

      case VerifyReleaseModalRadio.Reject:
        return '不通過';

      default:
        return '確認';
    }
  }, [currentRadioValue]);

  const disabled = useMemo(() => {
    switch (currentRadioValue) {
      case VerifyReleaseModalRadio.Schedule:
        return !releasedAt || acting;

      case VerifyReleaseModalRadio.Reject:
        return !rejectReason || acting;

      default:
        return acting;
    }
  }, [currentRadioValue, rejectReason, releasedAt, acting]);

  const onConfirm = useMemo(() => {
    switch (currentRadioValue) {
      case VerifyReleaseModalRadio.Now:
        return async (): Promise<void> => {
          setActing(true);

          try {
            await onRelease(dayjs(Date.now()).toISOString());
          } finally {
            setActing(false);
          }

          closeModal();
        };

      case VerifyReleaseModalRadio.Schedule:
        return async (): Promise<void> => {
          setActing(true);

          try {
            await onRelease(dayjs(releasedAt).toISOString());
          } finally {
            setActing(false);
          }

          closeModal();
        };

      case VerifyReleaseModalRadio.Approve:
        return async (): Promise<void> => {
          setActing(true);

          try {
            await onApprove?.();
          } finally {
            setActing(false);
          }

          closeModal();
        };

      case VerifyReleaseModalRadio.Reject:
        return async (): Promise<void> => {
          setActing(true);

          try {
            await onReject?.(rejectReason);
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
  }, [currentRadioValue, onRelease, closeModal, releasedAt, onApprove, onReject, rejectReason]);

  return (
    <Modal
      open={open}
      modalType="standard"
      title={title}
      titleAlign="left"
      showStatusTypeIcon={showStatusTypeIcon}
      modalStatusType="success"
      cancelText="取消"
      confirmText={confirmText}
      cancelButtonProps={{
        type: 'button',
        variant: 'base-secondary',
      }}
      confirmButtonProps={{
        type: 'button',
        variant: currentRadioValue === VerifyReleaseModalRadio.Reject ? 'destructive-primary' : 'base-primary',
        disabled,
        loading: acting,
      }}
      onCancel={closeModal}
      onConfirm={onConfirm}
      showModalHeader
      showModalFooter
    >
      <div className={classes.modalBody}>
        <RadioGroup
          size="main"
          value={currentRadioValue}
          className={classes.radioGroup}
          onChange={e => {
            setCurrentRadioValue(e.target.value as VerifyReleaseModalRadio);
          }}
        >
          <Radio value={VerifyReleaseModalRadio.Now}>立即發佈文章至最新版本</Radio>
          <div className={classes.radioWrapper}>
            <Radio value={VerifyReleaseModalRadio.Schedule}>預約發佈文章至最新版本</Radio>
            <DateTimePicker
              size="main"
              value={releasedAt}
              onChange={date => {
                setReleasedAt(date ?? '');
              }}
              isDateDisabled={date => dayjs(date).isBefore(dayjs(), 'day')}
              disabled={currentRadioValue !== VerifyReleaseModalRadio.Schedule}
            />
          </div>
          {(withApprove || withReject) && <div className={classes.divider} />}
          {withApprove && <Radio value={VerifyReleaseModalRadio.Approve}>即刻通過審查 （文章會將移至可發佈）</Radio>}
          {withReject && (
            <div className={classes.rejectWrapper}>
              <Radio value={VerifyReleaseModalRadio.Reject}>不通過 （文章會將移至草稿區）</Radio>
              {currentRadioValue === VerifyReleaseModalRadio.Reject && (
                <div className={classes.rejectField}>
                  <Typography variant="body" color="text-neutral">
                    當審核未通過時，內容將自動移至草稿區，需修改後重新送審。
                  </Typography>
                  <Textarea
                    label="不通過原因"
                    value={rejectReason}
                    onChange={value => {
                      setRejectReason(value);
                    }}
                    autoFocus
                    disabled={currentRadioValue !== VerifyReleaseModalRadio.Reject}
                  />
                </div>
              )}
            </div>
          )}
        </RadioGroup>
      </div>
    </Modal>
  );
};

export { VerifyReleaseModal };

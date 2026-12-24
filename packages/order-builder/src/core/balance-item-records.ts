import { minus, plus, pow } from '../utils/decimal';
import { RoundStrategy } from './configs/typings';
import { OrderItem, OrderItemRecord } from './typings';

/**
 * The records can end up off the order price: by a few units after rounding each share, or by more when a discount
 * is worth more than the items it matched. Only the records are corrected; the price and policy discounts are untouched.
 * No record goes below zero, so a gap larger than the discounted items can absorb remains.
 */
export function balanceItemRecords<Item extends OrderItem>(
  records: OrderItemRecord<Item>[],
  price: number,
  strategy: RoundStrategy,
): OrderItemRecord<Item>[] {
  const diff = minus(
    records.reduce((sum, record) => plus(sum, record.finalPrice), 0),
    price,
  );

  const sign = Math.sign(diff);
  // A positive diff needs more discount, a negative one gives some back.
  const getCapacity = (record: OrderItemRecord<Item>): number =>
    record.discountRecords.length > 0 ? Math.max(sign > 0 ? record.finalPrice : record.discountValue, 0) : 0;

  const targets = records
    .map((record, index) => ({ record, index }))
    .filter(({ record }) => getCapacity(record) > 0)
    .sort((a, b) => b.record.discountValue - a.record.discountValue || a.index - b.index);

  if (diff === 0 || targets.length === 0) return records;

  const gap = Math.abs(diff);
  // Rounded orders spread the gap in whole precision units, others put it on as few records as possible.
  const unit = strategy.type === 'every-calculation' ? pow(10, -strategy.precision) : gap;
  const share = Math.max(Math.floor(gap / unit / targets.length), 1) * unit;

  const { remaining, balanced } = targets.reduce(
    (state, { record, index }) => {
      const value = Math.min(share, getCapacity(record), state.remaining);

      return value > 0
        ? {
            remaining: minus(state.remaining, value),
            balanced: state.balanced.map((current, position) =>
              position === index ? addDiscount(current, sign * value) : current,
            ),
          }
        : state;
    },
    { remaining: gap, balanced: records },
  );

  // Every pass either uses up the gap or shrinks what the targets can still take.
  return remaining > 0 ? balanceItemRecords(balanced, price, strategy) : balanced;
}

function addDiscount<Item extends OrderItem>(record: OrderItemRecord<Item>, value: number): OrderItemRecord<Item> {
  const last = record.discountRecords[record.discountRecords.length - 1];

  return {
    ...record,
    discountValue: plus(record.discountValue, value),
    finalPrice: minus(record.finalPrice, value),
    discountRecords: [
      ...record.discountRecords.slice(0, -1),
      { ...last, discountValue: plus(last.discountValue, value) },
    ],
  };
}

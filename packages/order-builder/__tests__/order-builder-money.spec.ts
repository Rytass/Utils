import { balanceItemRecords } from '../src/core/balance-item-records';
import { EveryCalculationRoundStrategy } from '../src/core/configs/round-strategy/every-calculation-round-strategy.config';
import { OrderItem, OrderItemRecord } from '../src/core/typings';
import { ItemIncluded, Order, OrderBuilder, PercentageDiscount, ValueDiscount, QuantityThreshold } from '../src';

const recordsTotal = (order: Order): number => order.itemRecords.reduce((sum, record) => sum + record.finalPrice, 0);

describe('order money corrections', () => {
  it('discounts an item once when two conditions match it', () => {
    const order = new OrderBuilder({
      policies: [
        new PercentageDiscount(0.9, [new ItemIncluded({ items: 'A' }), new ItemIncluded({ items: 'A' })], {
          onlyMatched: true,
        }),
      ],
    }).build({ items: [{ id: 'A', unitPrice: 50, quantity: 1 }] });

    expect(order.discountValue).toBe(5);
  });

  it.each([new ItemIncluded({ items: 'A' }), new QuantityThreshold(1)])(
    'only waives the shipping fee when free-shipping conditions match goods',
    condition => {
      const order = new OrderBuilder({ logistics: { price: 80, freeConditions: condition } }).build({
        items: [{ id: 'A', unitPrice: 50, quantity: 1 }],
      });

      expect(order.price).toBe(50);
      expect(order.logisticsRecord?.finalPrice).toBe(0);
    },
  );

  it('keeps price and item records equal when the same id is added again', () => {
    const order = new OrderBuilder({ policies: [new PercentageDiscount(0.5)] }).build({
      items: [{ id: 'A', unitPrice: 10, quantity: 1 }],
    });

    order.addItem({ id: 'A', unitPrice: 60, quantity: 1 });

    expect(order.price).toBe(35);
    expect(recordsTotal(order)).toBe(35);
  });

  it('prices repeated lines of one id separately in item-based picking', () => {
    const order = new OrderBuilder({
      policies: [[new PercentageDiscount(0.9, new ItemIncluded({ items: 'A' }), { onlyMatched: true })]],
    }).build({ items: [{ id: 'A', unitPrice: 10, quantity: 1 }] });

    order.addItem({ id: 'A', unitPrice: 60, quantity: 1 });

    expect(order.price).toBe(63);
    expect(recordsTotal(order)).toBe(63);
  });

  it.each(['price-weighted-average', 'quantity-weighted-average'] as const)(
    'hands the rounding remainder to the records (%s)',
    discountMethod => {
      const order = new OrderBuilder({ discountMethod, policies: [new ValueDiscount(100)] }).build({
        items: ['A', 'B', 'C'].map(id => ({ id, unitPrice: 100, quantity: 1 })),
      });

      expect(order.price).toBe(200);
      expect(recordsTotal(order)).toBe(200);
      expect(order.itemRecords.map(record => record.discountValue)).toEqual([34, 33, 33]);
      expect(order.itemRecords[0].discountRecords.map(record => record.discountValue)).toEqual([34]);
    },
  );

  it('never pushes a record below zero when the gap is larger than one record can take', () => {
    const record = (finalPrice: number, discountValue: number): OrderItemRecord<OrderItem> =>
      ({ finalPrice, discountValue, discountRecords: [{ discountValue }] }) as unknown as OrderItemRecord<OrderItem>;

    const finalPrices = (price: number): number[] =>
      balanceItemRecords(
        [record(1, 50), record(30, 20), record(40, 10)],
        price,
        new EveryCalculationRoundStrategy(0),
      ).map(item => item.finalPrice);

    expect(finalPrices(11)).toEqual([0, 0, 11]);
    expect(finalPrices(-5)).toEqual([0, 0, 0]);
  });
});

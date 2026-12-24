import { Condition, ItemIncluded, PriceThreshold } from '../conditions';
import { ItemGiveawayDiscount } from '../policies';
import { getOrderItems } from '../policies/discount/utils';
import { uuid } from '../utils/uuid';
import { Order } from './order';
import { OrderBuilder } from './order-builder';
import { FlattenOrderItem, OrderItem, OrderLogistics } from './typings';

/** ------------------- Order ------------------- */
export function generateNewOrderId(): string {
  return `ORDER:${uuid()}`;
}

/** ------------------- Logistics ------------------- */

export const ORDER_LOGISTICS_ID = '__LOGISTICS__';
export const ORDER_LOGISTICS_NAME = 'logistics';

function getConditions(target: Condition | Condition[] | undefined): Condition[] {
  // Copied: the caller appends to the result, and `target` belongs to the user's logistics config.
  if (Array.isArray(target)) return [...target];

  if (typeof target === 'undefined') return [];

  return [target];
}

// The free conditions only decide whether shipping is free; they never make the matched goods free.
class FreeLogisticsDiscount extends ItemGiveawayDiscount {
  matchedItems(order: Order): FlattenOrderItem[] {
    return getOrderItems(order).filter(item => item.id === ORDER_LOGISTICS_ID);
  }
}

export function applyOrderLogisticAndReturnLogisticsItem<Item extends OrderItem>(
  orderBuilder: OrderBuilder,
  logistics: OrderLogistics,
): Item {
  const logisticsItem = {
    id: ORDER_LOGISTICS_ID,
    name: logistics?.name || ORDER_LOGISTICS_NAME,
    quantity: 1,
    unitPrice: logistics.price,
  } as Item;

  const freeConditions = getConditions(logistics.freeConditions);

  if (typeof logistics?.threshold === 'number') {
    freeConditions.push(new PriceThreshold(logistics.threshold));
  }

  if (freeConditions.length > 0) {
    orderBuilder.removePolicy(ORDER_LOGISTICS_ID);
    orderBuilder.addPolicy(
      new FreeLogisticsDiscount(
        1,
        [
          ...freeConditions,
          new ItemIncluded({
            items: ORDER_LOGISTICS_ID,
            scope: 'id',
          }),
        ],
        { id: ORDER_LOGISTICS_ID, onlyMatched: true },
      ),
    );
  }

  return logisticsItem;
}

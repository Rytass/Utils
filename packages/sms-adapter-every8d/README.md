# Rytass Utils - Every8D SMS Adapter

Comprehensive SMS service adapter for Every8D, Taiwan's leading SMS gateway provider. Offers reliable SMS delivery with support for single messages, batch processing, and Taiwan mobile number validation for local and international messaging needs.

## Features

- [x] Single SMS message sending
- [x] Batch SMS processing (same message to multiple recipients)
- [x] Multi-target SMS with different messages
- [x] Taiwan mobile number validation and normalization
- [x] International number support (configurable)
- [x] Delivery status query
- [x] Credit balance query
- [x] Request timeout
- [x] Cost-effective bulk messaging

## Installation

```bash
npm install @rytass/sms-adapter-every8d
# or
yarn add @rytass/sms-adapter-every8d
```

## Basic Usage

### Service Setup

```typescript
import { SMSServiceEvery8D } from '@rytass/sms-adapter-every8d';

const smsService = new SMSServiceEvery8D({
  username: 'YOUR_EVERY8D_USERNAME',
  password: 'YOUR_EVERY8D_PASSWORD',
  baseUrl: 'https://api.e8d.tw', // Default API endpoint
  onlyTaiwanMobileNumber: true, // Restrict to Taiwan numbers only
});
```

### Send Single SMS

```typescript
// Send single SMS message
const result = await smsService.send({
  mobile: '0987654321',
  text: 'Hello! This is a test message from Every8D.',
});

console.log('Message ID:', result.messageId);
console.log('Status:', result.status);  // SMSRequestResult.SUCCESS or SMSRequestResult.FAILED
console.log('Mobile:', result.mobile);
```

### Send to Multiple Recipients (Same Message)

```typescript
// Send same message to multiple recipients
const batchResult = await smsService.send({
  mobileList: ['0987654321', '0912345678', '0923456789'],
  text: 'Important notification: Your order has been shipped!',
});

// Returns array of results for each recipient
batchResult.forEach((result, index) => {
  console.log(`Recipient ${index + 1}:`, result.status);
});
```

### Send Different Messages to Different Recipients

```typescript
// Send different messages to different recipients
const multipleResults = await smsService.send([
  {
    mobile: '0987654321',
    text: 'Dear John, your appointment is confirmed for tomorrow at 10 AM.',
  },
  {
    mobile: '0912345678',
    text: 'Hi Mary, your package will arrive today between 2-4 PM.',
  },
  {
    mobile: '0923456789',
    text: 'Hello Mike, thank you for your purchase! Your receipt is attached.',
  },
]);

multipleResults.forEach((result, index) => {
  console.log(`Message ${index + 1} status:`, result.status);
});
```

## Configuration Options

### SMSServiceEvery8D Options

| Property                 | Type      | Required | Default                | Description                            |
| ------------------------ | --------- | -------- | ---------------------- | -------------------------------------- |
| `username`               | `string`  | Yes      | -                      | Every8D account username               |
| `password`               | `string`  | Yes      | -                      | Every8D account password               |
| `baseUrl`                | `string`  | No       | `'https://api.e8d.tw'` | API base URL                           |
| `onlyTaiwanMobileNumber` | `boolean` | No       | `false`                | Restrict to Taiwan mobile numbers only |
| `timeout`                | `number`  | No       | `30000`                | Milliseconds per request; `0` disables |

Every8D's API 2.1 specification v2.2 gives `https://new.e8d.tw` as the site; set `baseUrl` to it if your account was told to move.

## Taiwan Mobile Number Handling

### Automatic Number Normalization

```typescript
// These formats are all normalized to 0987654321
const validFormats = [
  '0987654321', // Standard format
  '0987-654-321', // With dashes
  '0987 654 321', // With spaces
  '+886987654321', // International format
  '886987654321', // International without +
];

// All will be normalized automatically
for (const number of validFormats) {
  const result = await smsService.send({
    mobile: number,
    text: 'Test message',
  });
}
```

### Taiwan Number Validation

```typescript
// Enable Taiwan-only validation
const strictService = new SMSServiceEvery8D({
  username: 'your-username',
  password: 'your-password',
  onlyTaiwanMobileNumber: true,
});

try {
  // This will work - Taiwan mobile number
  await strictService.send({
    mobile: '0987654321',
    text: 'Valid Taiwan number',
  });

  // This will throw error - international number
  await strictService.send({
    mobile: '+1234567890',
    text: 'Invalid for Taiwan-only mode',
  });
} catch (error) {
  console.error('Number validation error:', error.message);
}
```

## Advanced Usage

### Message Status Tracking

```typescript
// Send message and track delivery status
const result = await smsService.send({
  mobile: '0987654321',
  text: 'Order confirmation: #12345',
});

import { SMSRequestResult } from '@rytass/sms';

switch (result.status) {
  case SMSRequestResult.SUCCESS:
    console.log('Message sent successfully');
    console.log('Message ID:', result.messageId);
    break;
  case SMSRequestResult.FAILED:
    console.error('Message delivery failed');
    if (result.errorMessage) {
      console.error('Error:', result.errorMessage);
      console.error('Error Code:', result.errorCode);
    }
    break;
  default:
    console.log('Unknown status:', result.status);
}
```

`SUCCESS` means Every8D accepted the message, not that the phone received it. Ask for that afterwards:

### Delivery Status

```typescript
import { Every8DDeliveryStatus } from '@rytass/sms-adapter-every8d';

const { total, records } = await smsService.getDeliveryStatus(result.messageId!);

records.forEach(({ mobile, status, receivedAt }) => {
  console.log(mobile, status === Every8DDeliveryStatus.DELIVERED ? `received at ${receivedAt}` : status);
});
```

- One `messageId` covers every recipient of the same text in a `send()`. A page holds up to 1000 records: pass `{ page: 2 }` for the next, while `total` counts the whole batch.
- `total: 0` means either that there are no records yet or that Every8D does not know the id; its answer is the same for both.
- `sentAt` and `receivedAt` are the strings Every8D returns. Its specification does not name their time zone.
- `status` may be a number outside `Every8DDeliveryStatus` if Every8D adds one.

### Credit Balance

```typescript
const credit = await smsService.getCredit(); // 1000
```

### Batch Processing with Error Handling

```typescript
// Robust batch processing
const recipients = [
  '0987654321',
  '0912345678',
  'invalid-number', // This will be handled gracefully
  '0923456789',
];

const message = 'Your verification code is 123456';

try {
  const results = await smsService.send({
    mobileList: recipients,
    text: message,
  });

  // Process results
  const successful = results.filter(r => r.status === SMSRequestResult.SUCCESS).length;
  const failed = results.filter(r => r.status === SMSRequestResult.FAILED).length;

  console.log(`Batch completed: ${successful} successful, ${failed} failed`);
} catch (error) {
  console.error('Batch processing error:', error);
}
```

### Template Messages

```typescript
// Create reusable message templates
class SMSTemplates {
  static verification(code: string): string {
    return `Your verification code is ${code}. Valid for 10 minutes.`;
  }

  static orderConfirmation(orderNumber: string, amount: number): string {
    return `Order ${orderNumber} confirmed. Total: NT$${amount}. Thank you!`;
  }

  static appointmentReminder(date: string, time: string): string {
    return `Reminder: Your appointment is on ${date} at ${time}. Please arrive 10 minutes early.`;
  }
}

// Use templates
await smsService.send({
  mobile: '0987654321',
  text: SMSTemplates.verification('123456'),
});

await smsService.send({
  mobile: '0912345678',
  text: SMSTemplates.orderConfirmation('ORD001', 1500),
});
```

## Integration Examples

### E-commerce Order Notifications

```typescript
class OrderNotificationService {
  constructor(private smsService: SMSServiceEvery8D) {}

  async sendOrderConfirmation(order: any) {
    const message = `
      Order Confirmed! 
      Order #: ${order.id}
      Total: NT$${order.total}
      Estimated delivery: ${order.deliveryDate}
      Track: ${order.trackingUrl}
    `.trim();

    return await this.smsService.send({
      mobile: order.customerPhone,
      text: message,
    });
  }

  async sendShippingNotification(order: any) {
    const message = `Your order #${order.id} has been shipped! Tracking: ${order.trackingNumber}`;

    return await this.smsService.send({
      mobile: order.customerPhone,
      text: message,
    });
  }
}
```

### Authentication Service

```typescript
class AuthSMSService {
  constructor(private smsService: SMSServiceEvery8D) {}

  async sendVerificationCode(phoneNumber: string): Promise<string> {
    // Generate 6-digit verification code
    const code = Math.random().toString().slice(-6);

    const message = `Your verification code is ${code}. Do not share this code with others.`;

    const result = await this.smsService.send({
      mobile: phoneNumber,
      text: message,
    });

    if (result.status === SMSRequestResult.SUCCESS) {
      // Store code in cache/database with expiration
      await this.storeVerificationCode(phoneNumber, code);
      return code;
    } else {
      throw new Error(`SMS delivery failed: ${result.errorMessage}`);
    }
  }

  async send2FACode(phoneNumber: string, serviceName: string): Promise<void> {
    const code = Math.random().toString().slice(-6);

    const message = `${serviceName} login code: ${code}. Valid for 5 minutes.`;

    await this.smsService.send({
      mobile: phoneNumber,
      text: message,
    });

    await this.store2FACode(phoneNumber, code);
  }

  private async storeVerificationCode(phone: string, code: string) {
    // Implementation depends on your storage solution
    // Redis, database, or in-memory cache
  }

  private async store2FACode(phone: string, code: string) {
    // Store with shorter expiration for 2FA
  }
}
```

### Marketing Campaign Service

```typescript
class MarketingCampaignService {
  constructor(private smsService: SMSServiceEvery8D) {}

  async sendPromotionalCampaign(customers: any[], campaignMessage: string) {
    // Split into batches to avoid rate limiting
    const batchSize = 100;
    const batches = [];

    for (let i = 0; i < customers.length; i += batchSize) {
      batches.push(customers.slice(i, i + batchSize));
    }

    const results = [];

    for (const batch of batches) {
      const phoneNumbers = batch.map(customer => customer.phoneNumber);

      try {
        const batchResult = await this.smsService.send({
          mobileList: phoneNumbers,
          text: campaignMessage,
        });

        results.push(...batchResult);

        // Add delay between batches to respect rate limits
        await this.delay(1000);
      } catch (error) {
        console.error(`Batch failed:`, error);
      }
    }

    return this.analyzeCampaignResults(results);
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  private analyzeCampaignResults(results: Every8DSMSSendResponse[]) {
    const successful = results.filter(r => r.status === SMSRequestResult.SUCCESS).length;
    const failed = results.filter(r => r.status === SMSRequestResult.FAILED).length;

    return {
      total: results.length,
      successful,
      failed,
      successRate: (successful / results.length) * 100,
    };
  }
}
```

## Environment Configuration

```bash
# .env
EVERY8D_USERNAME=your_username
EVERY8D_PASSWORD=your_password
EVERY8D_BASE_URL=https://api.e8d.tw
EVERY8D_TAIWAN_ONLY=true
```

```typescript
const smsService = new SMSServiceEvery8D({
  username: process.env.EVERY8D_USERNAME!,
  password: process.env.EVERY8D_PASSWORD!,
  baseUrl: process.env.EVERY8D_BASE_URL || 'https://api.e8d.tw',
  onlyTaiwanMobileNumber: process.env.EVERY8D_TAIWAN_ONLY === 'true',
});
```

## Error Handling

`send()` does not throw when Every8D refuses a message; the result says so. `getCredit()` and `getDeliveryStatus()` throw an `Every8DRequestError`. A connection failure or a timeout throws an `AxiosError` from all three.

```typescript
import { SMSRequestResult } from '@rytass/sms';
import { Every8DError, Every8DRequestError } from '@rytass/sms-adapter-every8d';

const result = await smsService.send({ mobile: '0987654321', text: 'Test message' });

if (result.status === SMSRequestResult.FAILED && result.errorCode === Every8DError.FORMAT_ERROR) {
  console.error(result.errorMessage);
}

try {
  await smsService.getCredit();
} catch (error) {
  if (error instanceof Every8DRequestError) {
    console.error(error.code, error.message); // -99 發生不明錯誤
  }
}
```

**There is no automatic retry.** A `send()` that timed out may still have been accepted, so sending it again can deliver it twice. An array of different texts goes out one text at a time: if one request throws, the texts before it have already been sent and their results are lost. Send them in separate calls when you need to know which ones went out.

**Do not log an `AxiosError` whole.** Its `config.data` holds the account and password of the request.

## Testing

### Development Testing

```typescript
// Test with valid Taiwan numbers
const testNumbers = ['0987654321', '0912345678', '0923456789'];

const testMessage = 'This is a test message from development environment.';

// Test individual sends
for (const number of testNumbers) {
  try {
    const result = await smsService.send({
      mobile: number,
      text: `${testMessage} (Individual test)`,
    });
    console.log(`${number}: ${result.status}`);
  } catch (error) {
    console.error(`${number} failed:`, error.message);
  }
}

// Test batch send
const batchResult = await smsService.send({
  mobileList: testNumbers,
  text: `${testMessage} (Batch test)`,
});

console.log(
  'Batch test results:',
  batchResult.map(r => r.status),
);
```

## NestJS Integration

```typescript
import { Injectable } from '@nestjs/common';
import { SMSServiceEvery8D } from '@rytass/sms-adapter-every8d';

@Injectable()
export class SMSService {
  private readonly smsService: SMSServiceEvery8D;

  constructor() {
    this.smsService = new SMSServiceEvery8D({
      username: process.env.EVERY8D_USERNAME!,
      password: process.env.EVERY8D_PASSWORD!,
      onlyTaiwanMobileNumber: true,
    });
  }

  async sendSMS(phoneNumber: string, message: string) {
    return await this.smsService.send({
      mobile: phoneNumber,
      text: message,
    });
  }

  async sendBatchSMS(phoneNumbers: string[], message: string) {
    return await this.smsService.send({
      mobileList: phoneNumbers,
      text: message,
    });
  }
}
```

## Best Practices

### Security

- Store credentials securely in environment variables
- Never expose API credentials in client-side code
- Implement rate limiting to prevent abuse
- Log SMS activities for audit purposes

### Performance

- Use batch sending for multiple recipients with same message
- Do not retry a `send()` that timed out without checking whether it went out
- Add delays between large batch operations
- Monitor account credit with `getCredit()`

### User Experience

- Keep messages concise and clear
- Include opt-out instructions for marketing messages
- Provide delivery status feedback when possible
- Use templates for consistent messaging

### Compliance

- Comply with Taiwan telecommunications regulations
- Respect user preferences and opt-out requests
- Follow GDPR guidelines for international users
- Maintain message content standards

## License

MIT

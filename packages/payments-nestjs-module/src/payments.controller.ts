import {
  Controller,
  Get,
  Inject,
  Logger,
  NotFoundException,
  Param,
  Post,
  type RawBodyRequest,
  Req,
  Res,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import type { PaymentGateway } from '@rytass/payments';
import { PAYMENTS_GATEWAY } from './typings/symbol';
import { IsPublic } from '@rytass/member-base-nestjs-module';
import { WithServerGateway } from './typings/with-server-gateway.dto';

@Controller('/payments')
export class PaymentsController {
  private readonly logger = new Logger(PaymentsController.name);

  constructor(
    @Inject(PAYMENTS_GATEWAY)
    private readonly gateway: PaymentGateway & WithServerGateway,
  ) {}

  @IsPublic()
  @Get('/checkout/:orderNo')
  checkout(@Param('orderNo') _orderNo: string, @Req() req: RawBodyRequest<Request>, @Res() res: Response): void {
    if (!this.gateway.defaultServerListener) {
      throw new NotFoundException('Page Not Found');
    }

    this.handleListenerResult(this.gateway.defaultServerListener(req, res), res);
  }

  @IsPublic()
  @Post('/callbacks')
  callbacks(@Req() req: RawBodyRequest<Request>, @Res() res: Response): void {
    if (!this.gateway.defaultServerListener) {
      throw new NotFoundException('Page Not Found');
    }

    this.handleListenerResult(this.gateway.defaultServerListener(req, res), res);
  }

  // listener 以 @Res() 自行回應，Nest 不會接手它的 rejection；未捕捉會讓整個 process 結束
  private handleListenerResult(result: Promise<void> | void, res: Response): void {
    Promise.resolve(result).catch((error: unknown) => {
      this.logger.error(error instanceof Error ? error.stack : String(error));

      if (!res.headersSent) {
        res.statusCode = 500;
      }

      res.end();
    });
  }
}

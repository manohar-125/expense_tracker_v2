import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
} from '@nestjs/common';
import { InvestmentsService, CreateInvestmentDto, UpdateInvestmentDto } from './investments.service';
import { CurrentUser, AuthUserPayload } from '../auth/jwt-auth.guard';

@Controller('investments')
export class InvestmentsController {
  constructor(private readonly investmentsService: InvestmentsService) {}

  @Post()
  create(@CurrentUser() user: AuthUserPayload, @Body() dto: CreateInvestmentDto) {
    return this.investmentsService.create(user.userId, dto);
  }

  @Get('summary')
  getSummary(
    @CurrentUser() user: AuthUserPayload,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.investmentsService.getSummary(user.userId, { startDate, endDate });
  }

  @Get()
  findAll(
    @CurrentUser() user: AuthUserPayload,
    @Query('assetType') assetType?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('search') search?: string,
  ) {
    return this.investmentsService.findAll(user.userId, { assetType, startDate, endDate, search });
  }

  @Get(':id')
  findOne(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    return this.investmentsService.findOne(user.userId, id);
  }

  @Put(':id')
  update(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() dto: UpdateInvestmentDto,
  ) {
    return this.investmentsService.update(user.userId, id, dto);
  }

  @Delete(':id')
  remove(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    return this.investmentsService.remove(user.userId, id);
  }
}

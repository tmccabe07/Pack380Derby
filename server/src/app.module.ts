import { Module } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { DataVersionController } from './data-version/data-version.controller';
import { DataVersionInterceptor } from './data-version/data-version.interceptor';
import { DataVersionService } from './data-version/data-version.service';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { RacerModule } from './racer/racer.module';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './prisma/prisma.module';
import { CarModule } from './car/car.module';
import { HeatLaneModule } from './heat-lane/heat-lane.module';
import { RaceModule } from './race/race.module';
import { ResultsModule } from './results/results.module';
import { PublicationModule } from './publication/publication.module';
import { VotingModule } from './voting/voting.module';
import { CompetitionModule } from './competition/competition.module';
import { AdminModule } from './admin/admin.module';
import { AuthGuard } from './common/guards/auth.guard';
import { AuthController } from './auth/auth.controller';
import { configuration } from '../configuration';

@Module({
  imports: [
    RacerModule,
    ConfigModule.forRoot({
      envFilePath: `${process.cwd()}/config/env/${process.env.NODE_ENV}.env`,
      isGlobal: true,
      load: [configuration],
    }),
    PrismaModule,
    CarModule,
    HeatLaneModule,
    RaceModule,
    ResultsModule,
    VotingModule,
    PublicationModule,
    CompetitionModule,
    AdminModule,
  ],
  controllers: [AppController, AuthController, DataVersionController],
  providers: [
    AppService,
    DataVersionService,
    { provide: APP_INTERCEPTOR, useClass: DataVersionInterceptor },
    {
      provide: APP_GUARD,
      useClass: AuthGuard,
    },
  ],
})
export class AppModule {}

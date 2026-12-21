import { Controller, Get, Req } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { RequestWithRole } from '../common/auth/access';
import { Role } from '../common/auth/access';

@ApiTags('auth')
@ApiBearerAuth('bearer')
@Controller('auth')
export class AuthController {
  @Get('me')
  @ApiOperation({
    summary: 'Get the role of the presented token',
    description:
      'The app uses this to check a password at login and to decide whether to show organizer controls.',
  })
  @ApiResponse({ status: 200, description: '{ "role": "organizer" }' })
  @ApiResponse({ status: 401, description: 'Missing or wrong token' })
  me(@Req() request: RequestWithRole): { role: Role } {
    // The guard always sets role on routes that aren't public.
    return { role: request.role ?? Role.Participant };
  }
}

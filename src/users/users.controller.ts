import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AuthUser } from '../auth/auth.types';
import { UpdateMeDto } from './dto/update-me.dto';
import { User } from './entities/user.entity';
import { UsersService } from './users.service';

/**
 * Cada usuário só enxerga e altera a própria conta.
 * (A versão anterior deixava qualquer usuário logado listar, editar e apagar os outros.)
 */
@ApiTags('users')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing or invalid token.' })
@UseGuards(JwtAuthGuard)
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  @ApiOperation({ summary: 'Get the logged-in user' })
  @ApiOkResponse({ type: User })
  me(@CurrentUser() user: AuthUser): Promise<User> {
    return this.usersService.getById(user.id);
  }

  @Patch('me')
  @ApiOperation({ summary: 'Update name and/or password' })
  @ApiOkResponse({ type: User })
  update(
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateMeDto,
  ): Promise<User> {
    return this.usersService.updateMe(user.id, dto);
  }

  @Delete('me')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete the account and all its links' })
  @ApiNoContentResponse()
  remove(@CurrentUser() user: AuthUser): Promise<void> {
    return this.usersService.remove(user.id);
  }
}

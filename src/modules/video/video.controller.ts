import {
  Controller,
  Post,
  Put,
  Get,
  Param,
  Body,
  UploadedFile,
  UseInterceptors,
  UseGuards,
  Req,
  Res,
  Query,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { VideoService } from './video.service';
import { JwtAuthGuard } from '../../common/guard/jwt-auth.guard';
import { RolesGuard } from '../../common/guard/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/enums/role.enum';
import type { Response } from 'express';

@Controller('video')
@UseGuards(JwtAuthGuard, RolesGuard)
export class VideoController {
  constructor(private readonly videoService: VideoService) {}

  // ================= UPLOAD VIDEO =================
  @Post('upload')
  @Roles(Role.PRODUCER)
  @UseInterceptors(FileInterceptor('video'))
  async uploadVideo(
    @UploadedFile() file: Express.Multer.File,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.videoService.uploadVideo(
      {
        title: body.title,
        description: body.description,
        file,
      },
      req.user,
    );
  }

  // ================= UPLOAD THUMBNAIL =================
  @Post('upload-thumbnail/:id')
  @Roles(Role.PRODUCER)
  @UseInterceptors(FileInterceptor('thumbnail'))
  async uploadThumbnail(
    @UploadedFile() file: Express.Multer.File,
    @Param('id') id: string,
    @Req() req: any,
  ) {
    return this.videoService.uploadThumbnail(id, file, req.user);
  }

  // ================= UPDATE VIDEO =================
  @Put('update/:id')
  async updateVideo(
    @Param('id') id: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.videoService.updateVideo(
      id,
      {
        title: body.title,
        description: body.description,
      },
      req.user,
    );
  }

  // ================= STREAM VIDEO =================
  // quality = 360p | 480p | 720p | 1080p
  @Get('stream/:id')
  async streamVideo(
    @Param('id') id: string,
    @Query('quality') quality: string,
    @Res() res: Response,
  ) {
    const url = await this.videoService.getStreamUrl(id, quality);

    // Redirect client/player to Supabase CDN URL
    return res.redirect(url);
  }

  // ================= GET VIDEO DETAILS =================
  @Get(':id')
  async getVideo(@Param('id') id: string) {
    return this.videoService.getVideoDetails(id);
  }
}

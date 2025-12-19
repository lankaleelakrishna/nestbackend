import {
  Injectable,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { supabase } from '../../config/supabase';
import { v4 as uuid } from 'uuid';
import ffmpeg from 'fluent-ffmpeg';
import ffmpegPath from 'ffmpeg-static';
import * as fs from 'fs';
import * as path from 'path';

ffmpeg.setFfmpegPath(ffmpegPath as string);

@Injectable()
export class VideoService {
  constructor(private readonly prisma: PrismaService) {}

  // ===== SUPABASE UPLOAD =====
  private async uploadToSupabase(
    bucket: string,
    buffer: Buffer,
    mimeType: string,
    filePath: string,
  ) {
    const { error } = await supabase.storage
      .from(bucket)
      .upload(filePath, buffer, {
        contentType: mimeType,
        upsert: true,
      });

    if (error) throw new Error(error.message);

    return supabase.storage.from(bucket).getPublicUrl(filePath).data.publicUrl;
  }

  // ===== FFmpeg CONVERT =====
  private convert(input: string, output: string, height: number) {
    return new Promise<void>((resolve, reject) => {
      ffmpeg(input)
        .videoCodec('libx264')
        .size(`?x${height}`)
        .on('end', () => resolve())
        .on('error', reject)
        .save(output);
    });
  }

  // ===== UPLOAD VIDEO (360p,480p,720p,1080p) =====
  async uploadVideo(
    data: { title: string; description?: string; file: Express.Multer.File },
    user: any,
  ) {
    const video = await this.prisma.video.create({
      data: {
        title: data.title,
        description: data.description,
        creatorId: user.id,
        status: 'processing',
        videoUrl: '',
      },
    });

    const tmpDir = `tmp/${video.id}`;
    fs.mkdirSync(tmpDir, { recursive: true });

    const original = path.join(tmpDir, 'original.mp4');
    fs.writeFileSync(original, data.file.buffer);

    const qualities = [
      { h: 360, key: 'video360Url' },
      { h: 480, key: 'video480Url' },
      { h: 720, key: 'video720Url' },
      { h: 1080, key: 'video1080Url' },
    ];

    const urls: any = {};

    for (const q of qualities) {
      const out = path.join(tmpDir, `${q.h}.mp4`);
      await this.convert(original, out, q.h);

      urls[q.key] = await this.uploadToSupabase(
        'videos',
        fs.readFileSync(out),
        'video/mp4',
        `${video.id}/${q.h}p.mp4`,
      );
    }

    fs.rmSync(tmpDir, { recursive: true, force: true });

    return this.prisma.video.update({
      where: { id: video.id },
      data: {
        ...urls,
        status: 'ready',
      },
    });
  }

  // ===== UPLOAD THUMBNAIL =====
  async uploadThumbnail(id: string, file: Express.Multer.File, user: any) {
    const video = await this.prisma.video.findUnique({ where: { id } });
    if (!video) throw new NotFoundException('Video not found');
    if (video.creatorId !== user.id) throw new ForbiddenException();

    const thumbnailUrl = await this.uploadToSupabase(
      'images',
      file.buffer,
      file.mimetype,
      `thumbnails/${id}/${uuid()}.jpg`,
    );

    return this.prisma.video.update({
      where: { id },
      data: { thumbnailUrl },
    });
  }

  // ===== UPDATE VIDEO =====
  async updateVideo(
    id: string,
    dto: { title?: string; description?: string },
    user: any,
  ) {
    const video = await this.prisma.video.findUnique({ where: { id } });
    if (!video) throw new NotFoundException('Video not found');
    if (video.creatorId !== user.id && user.role !== 'ADMIN')
      throw new ForbiddenException();

    return this.prisma.video.update({
      where: { id },
      data: {
        title: dto.title ?? video.title,
        description: dto.description ?? video.description,
      },
    });
  }

  // ===== STREAM URL (QUALITY) =====
  async getStreamUrl(id: string, quality = '720p') {
    const video = await this.prisma.video.findUnique({ where: { id } });
    if (!video) throw new NotFoundException('Video not found');

    const map: any = {
      '360p': video.video360Url,
      '480p': video.video480Url,
      '720p': video.video720Url,
      '1080p': video.video1080Url,
    };

    return map[quality] || video.video720Url;
  }

  // ===== GET DETAILS =====
  async getVideoDetails(id: string) {
    const video = await this.prisma.video.findUnique({ where: { id } });
    if (!video) throw new NotFoundException('Video not found');
    return video;
  }
}

import { Injectable, BadRequestException, Logger } from '@nestjs/common';
import * as net from 'net';

@Injectable()
export class AntivirusService {
  private readonly logger = new Logger(AntivirusService.name);

  async scanBuffer(
    buffer: Buffer,
    filename: string,
    mimeType: string,
  ): Promise<void> {
    this.logger.log(
      `Scanning file buffer for security validation: ${filename}`,
    );

    if (buffer.length < 4) {
      throw new BadRequestException('File is empty or corrupt.');
    }

    // 1. Magic bytes check
    const header = buffer.toString('hex', 0, 4).toUpperCase();
    if (mimeType === 'application/pdf') {
      if (header !== '25504446') {
        throw new BadRequestException(
          'Invalid PDF file content. Magic bytes signature mismatch.',
        );
      }
    } else if (
      mimeType ===
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ) {
      if (header !== '504B0304') {
        throw new BadRequestException(
          'Invalid DOCX file content. Magic bytes signature mismatch.',
        );
      }
    } else {
      throw new BadRequestException(`Unsupported MIME type: ${mimeType}`);
    }

    // 2. Local EICAR signature check (fast local detection)
    const contentStr = buffer.toString('utf8');
    if (
      contentStr.includes('EICAR-STANDARD-ANTIVIRUS-TEST-FILE') ||
      contentStr.includes('X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD')
    ) {
      this.logger.error(
        `Malware signature detected locally: ${filename}! EICAR test signature matched.`,
      );
      throw new BadRequestException(
        'Virus detected: EICAR standard antivirus test signature.',
      );
    }

    // 3. ClamAV TCP scan (Enterprise scale)
    const clamavHost = process.env.CLAMAV_HOST;
    const clamavPort = parseInt(process.env.CLAMAV_PORT || '3310', 10);

    if (clamavHost) {
      this.logger.log(
        `Forwarding buffer to ClamAV Daemon scan at ${clamavHost}:${clamavPort}`,
      );
      try {
        const result = await this.scanClamav(buffer, clamavHost, clamavPort);
        if (result.isInfected) {
          this.logger.error(
            `ClamAV scan flagged file ${filename} as INFECTED! Virus: ${result.virusName}`,
          );
          throw new BadRequestException(
            `Virus detected: ClamAV signature "${result.virusName}". File blocked and quarantined.`,
          );
        }
        this.logger.log(`ClamAV scan completed. File ${filename} is clean.`);
      } catch (err) {
        if (err instanceof BadRequestException) {
          throw err;
        }
        this.logger.warn(
          `ClamAV scan skipped or failed: ${err.message}. Defaulting to clean local scan.`,
        );
      }
    } else {
      this.logger.log(
        'ClamAV host is not configured. Enterprise deep scanning skipped.',
      );
    }
  }

  private scanClamav(
    buffer: Buffer,
    host: string,
    port: number,
  ): Promise<{ isInfected: boolean; virusName?: string }> {
    return new Promise((resolve, reject) => {
      const socket = new net.Socket();
      let response = '';

      socket.setTimeout(8000); // 8s timeout

      socket.connect(port, host, () => {
        // Send INSTREAM command (zINSTREAM\0)
        const command = Buffer.from('zINSTREAM\0');
        socket.write(command);

        // Send the file buffer in one chunk
        // Length of chunk (4-byte unsigned big-endian integer)
        const lenHeader = Buffer.alloc(4);
        lenHeader.writeUInt32BE(buffer.length, 0);
        socket.write(lenHeader);
        socket.write(buffer);

        // Terminate the stream (4-byte of zero)
        const terminator = Buffer.alloc(4, 0);
        socket.write(terminator);
      });

      socket.on('data', (data) => {
        response += data.toString();
      });

      socket.on('close', () => {
        const trimmed = response.trim();
        if (trimmed.includes('FOUND')) {
          // Response format: stream: <virus> FOUND
          const match = trimmed.match(/stream:\s+(.+?)\s+FOUND/);
          resolve({
            isInfected: true,
            virusName: match ? match[1] : 'Unknown Virus',
          });
        } else {
          resolve({ isInfected: false });
        }
      });

      socket.on('error', (err) => {
        reject(err);
      });

      socket.on('timeout', () => {
        socket.destroy();
        reject(new Error('ClamAV scan connection timeout.'));
      });
    });
  }
}

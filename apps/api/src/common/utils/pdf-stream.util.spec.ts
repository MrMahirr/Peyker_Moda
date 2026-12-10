import { EventEmitter } from 'events';
import { Logger, NotFoundException } from '@nestjs/common';
import type { Response } from 'express';
import * as fs from 'fs';
import { sanitizePdfFilenameSegment, streamPdfFile } from './pdf-stream.util';

jest.mock('fs', () => ({
  existsSync: jest.fn(),
  createReadStream: jest.fn(),
}));

const mockedFs = jest.mocked(fs);

describe('pdf-stream.util', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('sanitizes unsafe filename segments', () => {
    expect(sanitizePdfFilenameSegment('FAT-2026/001..pdf')).toBe(
      'FAT-2026001pdf',
    );
    expect(sanitizePdfFilenameSegment('***')).toBe('belge');
  });

  it('throws NotFoundException when file does not exist', () => {
    mockedFs.existsSync.mockReturnValue(false);
    const res = {} as Response;

    expect(() => streamPdfFile(res, '/tmp/missing.pdf', 'invoice.pdf')).toThrow(
      NotFoundException,
    );
  });

  it('returns 500 JSON and logs when stream errors before headers are sent', () => {
    mockedFs.existsSync.mockReturnValue(true);
    const mockStream = Object.assign(new EventEmitter(), {
      pipe: jest.fn(),
    });
    mockedFs.createReadStream.mockReturnValue(
      mockStream as unknown as fs.ReadStream,
    );
    const loggerSpy = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);

    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    const res = {
      headersSent: false,
      setHeader: jest.fn(),
      removeHeader: jest.fn(),
      status,
      destroy: jest.fn(),
    } as unknown as Response;

    streamPdfFile(res, '/tmp/test.pdf', 'invoice.pdf');
    mockStream.emit('error', new Error('EACCES: permission denied'));

    expect(loggerSpy).toHaveBeenCalled();
    expect(res.removeHeader).toHaveBeenCalledWith('Content-Disposition');
    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith({
      statusCode: 500,
      message: 'PDF dosyası okunamadı',
    });
    expect(res.destroy).not.toHaveBeenCalled();
  });

  it('destroys response and logs when stream errors after headers are sent', () => {
    mockedFs.existsSync.mockReturnValue(true);
    const mockStream = Object.assign(new EventEmitter(), {
      pipe: jest.fn(),
    });
    mockedFs.createReadStream.mockReturnValue(
      mockStream as unknown as fs.ReadStream,
    );
    const loggerSpy = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);

    const status = jest.fn();
    const res = {
      headersSent: true,
      setHeader: jest.fn(),
      removeHeader: jest.fn(),
      status,
      destroy: jest.fn(),
    } as unknown as Response;

    streamPdfFile(res, '/tmp/test.pdf', 'invoice.pdf');
    mockStream.emit('error', new Error('EIO: read error'));

    expect(loggerSpy).toHaveBeenCalled();
    expect(res.destroy).toHaveBeenCalled();
    expect(status).not.toHaveBeenCalled();
  });
});

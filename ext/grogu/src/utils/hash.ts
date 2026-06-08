import * as crypto from 'crypto';

export function md5(content: string): string {
  return crypto.createHash('md5').update(content, 'utf8').digest('hex');
}

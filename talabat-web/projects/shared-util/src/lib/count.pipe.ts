import { Pipe, PipeTransform } from '@angular/core';

/** `2 | talCount: 'item'` → "2 items"; `1 | talCount: 'item'` → "1 item". English plural by default. */
@Pipe({ name: 'talCount' })
export class CountPipe implements PipeTransform {
  transform(count: number, singular: string, plural = `${singular}s`): string {
    return `${count} ${count === 1 ? singular : plural}`;
  }
}

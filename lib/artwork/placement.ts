export const placements = {
  'left-chest':'Left chest', 'right-chest':'Right chest', 'full-front':'Full front',
  'full-back':'Full back', 'left-sleeve':'Left sleeve', 'right-sleeve':'Right sleeve',
} as const
export function suggestedPlacement(note:string){
  const words=note.toLowerCase().replace(/[-_]/g,' ')
  return Object.keys(placements).find(key=>words.includes(key.replace('-',' '))) ||
    (/\bback\b/.test(words)?'full-back':/\bchest\b/.test(words)?'left-chest':'full-front')
}

// The Pix code of a donation, as the Banco Central lays it down (BR Code, a static one: no server, no bank's interface).
// https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/II_ManualdePadroesparaIniciacaodoPix.pdf

/** `name` and `city` are obligatory in the code, without accents; the payer's bank shows the name registered with the key. */
export const receiver = { key: 'msrakoski@gmail.com', name: 'RAKOSKI', city: 'BRASIL' }

const field = (id: string, value: string) => id + String(value.length).padStart(2, '0') + value

/** CRC-16/CCITT, begun at FFFF. */
function checksum(text: string) {
  let crc = 0xffff
  for (const c of text) {
    crc ^= c.charCodeAt(0) << 8
    for (let i = 0; i < 8; i++) crc = (crc & 0x8000 ? crc << 1 ^ 0x1021 : crc << 1) & 0xffff
  }
  return crc.toString(16).toUpperCase().padStart(4, '0')
}

/** The text of the QR code, which can also be pasted into a bank's app. Without `reais` the payer writes the amount. */
export function pix(reais?: number, { key, name, city } = receiver) {
  const code = field('00', '01') + field('26', field('00', 'br.gov.bcb.pix') + field('01', key)) + field('52', '0000') + field('53', '986') +
    (reais === undefined ? '' : field('54', reais.toFixed(2))) + field('58', 'BR') + field('59', name) + field('60', city) + field('62', field('05', '***')) + '6304'
  return code + checksum(code)
}

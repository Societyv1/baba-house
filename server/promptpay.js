import QRCode from 'qrcode';

function crc16(data) {
  let crc = 0xffff;
  for (let i = 0; i < data.length; i++) {
    crc ^= data.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function tlv(id, value) {
  const len = String(value.length).padStart(2, '0');
  return `${id}${len}${value}`;
}

function formatPromptPayTarget(target) {
  const sanitized = String(target).replace(/[^0-9]/g, '');
  if (sanitized.length === 13) {
    return tlv('02', sanitized); // National ID / Tax ID
  }
  // Phone number: replace leading 0 with 0066
  const phone = sanitized.startsWith('0')
    ? `0066${sanitized.slice(1)}`
    : sanitized.startsWith('66')
      ? `00${sanitized}`
      : sanitized;
  return tlv('01', phone);
}

export function buildPromptPayPayload(promptPayId, amount) {
  const merchantInfo = [
    tlv('00', 'A000000677010111'),
    formatPromptPayTarget(promptPayId),
  ].join('');

  const fields = [
    tlv('00', '01'),
    tlv('01', amount > 0 ? '12' : '11'),
    tlv('29', merchantInfo),
    tlv('53', '764'), // THB
    ...(amount > 0 ? [tlv('54', Number(amount).toFixed(2))] : []),
    tlv('58', 'TH'),
  ].join('');

  const payloadWithoutCrc = `${fields}6304`;
  return `${payloadWithoutCrc}${crc16(payloadWithoutCrc)}`;
}

export async function generatePromptPayQrDataUrl(promptPayId, amount) {
  const payload = buildPromptPayPayload(promptPayId, amount);
  const qrDataUrl = await QRCode.toDataURL(payload, {
    width: 320,
    margin: 2,
    color: {
      dark: '#0f172a',
      light: '#ffffff',
    },
  });
  return { payload, qrDataUrl };
}

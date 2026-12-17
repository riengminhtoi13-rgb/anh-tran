import mammoth from 'mammoth';
import JSZip from 'jszip';
import { createDirectorInteraction } from '../providers/geminiClient.ts';

export async function extractUploadedDocument(
  buffer: Buffer,
  originalName: string,
  mimeType: string,
): Promise<{ extractedText: string; sourceType: string; modelUsed?: string }> {
  const ext = originalName.toLowerCase().split('.').pop() || '';

  if (ext === 'txt' || ext === 'md' || mimeType.startsWith('text/')) {
    const text = buffer.toString('utf-8').trim();
    if (!text) {
      throw new Error('Tệp văn bản trống. Vui lòng kiểm tra lại nội dung tệp.');
    }
    return {
      extractedText: text,
      sourceType: 'text',
    };
  }

  if (
    ext === 'docx' ||
    mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    const result = await mammoth.extractRawText({ buffer });
    const text = (result.value || '').trim();
    if (!text) {
      throw new Error('Không tìm thấy văn bản trong tệp DOCX này.');
    }
    return {
      extractedText: text,
      sourceType: 'docx',
    };
  }

  if (
    ext === 'pptx' ||
    mimeType === 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  ) {
    const zip = await JSZip.loadAsync(buffer);
    const slideFiles = Object.keys(zip.files)
      .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
      .sort((a, b) => {
        const numA = parseInt(a.match(/slide(\d+)\.xml/i)?.[1] || '0', 10);
        const numB = parseInt(b.match(/slide(\d+)\.xml/i)?.[1] || '0', 10);
        return numA - numB;
      });

    const slidesText: string[] = [];
    for (const fileName of slideFiles) {
      const xml = await zip.files[fileName].async('text');
      const matches = Array.from(xml.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g)).map((m) =>
        m[1]
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/&quot;/g, '"')
          .replace(/&#39;/g, "'"),
      );
      if (matches.length > 0) {
        const slideIdx = fileName.match(/slide(\d+)\.xml/i)?.[1] || '';
        slidesText.push(`[Slide ${slideIdx}]\n${matches.join(' ')}`);
      }
    }

    const text = slidesText.join('\n\n').trim();
    if (!text) {
      throw new Error('Không tìm thấy nội dung chữ trong các slide của tệp PPTX.');
    }

    return {
      extractedText: text,
      sourceType: 'pptx',
    };
  }

  if (ext === 'pdf' || mimeType === 'application/pdf') {
    const base64 = buffer.toString('base64');
    const { interaction, modelUsed } = await createDirectorInteraction({
      input: [
        {
          type: 'document',
          mime_type: 'application/pdf',
          data: base64,
        },
        {
          type: 'text',
          text: 'Hãy trích xuất chính xác toàn bộ nội dung bài học từ tài liệu PDF này bằng tiếng Việt. Giữ nguyên mọi ký hiệu toán học, công thức (dùng LaTeX rõ ràng), định lý, ví dụ và bài tập. Không thêm bớt kiến thức ngoài tài liệu.',
        },
      ],
      store: false,
    });
    const text = (interaction.output_text || '').trim();
    if (!text) {
      throw new Error('Không thể đọc nội dung từ tệp PDF này.');
    }
    return {
      extractedText: text,
      sourceType: 'pdf',
      modelUsed,
    };
  }

  if (mimeType.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp'].includes(ext)) {
    const base64 = buffer.toString('base64');
    const safeMime = mimeType.startsWith('image/')
      ? mimeType
      : `image/${ext === 'jpg' ? 'jpeg' : ext}`;
    const { interaction, modelUsed } = await createDirectorInteraction({
      input: [
        {
          type: 'image',
          mime_type: safeMime,
          data: base64,
        },
        {
          type: 'text',
          text: 'Hãy đọc và chép lại chính xác nội dung toán học/bài học trong hình ảnh này bằng tiếng Việt. Giữ nguyên mọi ký hiệu toán học, phân số, căn thức, góc, tam giác, công thức (dạng LaTeX rõ ràng) và các số liệu ví dụ.',
        },
      ],
      store: false,
    });
    const text = (interaction.output_text || '').trim();
    if (!text) {
      throw new Error('Không đọc được nội dung chữ/công thức trong hình ảnh này.');
    }
    return {
      extractedText: text,
      sourceType: 'image',
      modelUsed,
    };
  }

  throw new Error(
    'Định dạng tệp chưa được hỗ trợ. Vui lòng chọn PDF, DOCX, PPTX, TXT hoặc hình ảnh (PNG/JPG/WEBP).',
  );
}

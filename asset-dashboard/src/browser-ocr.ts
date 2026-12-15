import { parseOCR } from '../server/import.ts';
import { wordsToBoxes, type OCRWord } from './ocr-boxes';
import type { Category } from './domain';
type Block = { paragraphs: { lines: { words: OCRWord[] }[] }[] };
type Worker = {
  recognize(
    image: string,
    options: object,
    output: object,
  ): Promise<{ data: { blocks: Block[] | null } }>;
  terminate(): Promise<unknown>;
  setParameters(p: object): Promise<unknown>;
};
type Engine = { createWorker(lang: string, mode: number, options: object): Promise<Worker> };
let enginePromise: Promise<Engine> | undefined;
function engine(): Promise<Engine> {
  if (!enginePromise)
    enginePromise = new Promise<Engine>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = '/ocr/v6/tesseract.min.js';
      script.onload = () => resolve((window as unknown as { Tesseract: Engine }).Tesseract);
      script.onerror = () => {
        script.remove();
        reject(new Error('识别引擎加载失败，请检查网络后重试'));
      };
      document.head.appendChild(script);
    }).catch((e) => {
      enginePromise = undefined;
      throw e;
    });
  return enginePromise;
}
export async function recognizeScreenshot(
  image: string,
  categories: Category[],
  signal: AbortSignal,
  progress: (s: string) => void,
) {
  let worker: Worker | undefined;
  let finished = false;
  let fail!: (reason: Error) => void;
  const failure = new Promise<never>((_, reject) => {
    fail = reject;
  });
  const cancelled = () => {
    if (finished) {
      void worker?.terminate();
      throw new Error('识别已结束');
    }
    if (signal.aborted) throw new DOMException('已取消识别', 'AbortError');
  };
  const abort = () => {
    fail(new DOMException('已取消识别', 'AbortError'));
  };
  signal.addEventListener('abort', abort, { once: true });
  const timeout = setTimeout(() => fail(new Error('识别超时，请重试或对照原图手动填写')), 180000);
  const run = async () => {
    cancelled();
    progress('正在加载识别引擎，首次使用需下载模型…');
    const api = await engine();
    cancelled();
    const bitmap = new Image();
    bitmap.src = image;
    await bitmap.decode();
    cancelled();
    if (bitmap.naturalWidth * bitmap.naturalHeight > 24000000)
      throw new Error('图片尺寸过大，请裁剪到资产表格区域后重试');
    worker = await api.createWorker('chi_sim+eng', 1, {
      workerPath: new URL('/ocr/v6/worker.min.js', location.origin).href,
      corePath: new URL('/ocr/v6/', location.origin).href,
      langPath: new URL('/ocr/v6/', location.origin).href,
      workerBlobURL: false,
      errorHandler: () => fail(new Error('识别引擎加载或运行失败，请检查网络后重试')),
      logger: (m: { status: string; progress: number }) => {
        if (finished || signal.aborted) return;
        if (m.status === 'recognizing text')
          progress(`正在识别截图 ${Math.round(m.progress * 100)}%`);
        else if (m.status === 'loading language traineddata')
          progress(`正在加载中英文模型 ${Math.round(m.progress * 100)}%（首次稍慢）`);
      },
    });
    cancelled();
    await worker.setParameters({ tessedit_pageseg_mode: '11', preserve_interword_spaces: '1' });
    const { data } = await worker.recognize(image, {}, { blocks: true });
    cancelled();
    const words = (data.blocks ?? []).flatMap((b) =>
      b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words)),
    );
    const drafts = parseOCR(
      wordsToBoxes(words, bitmap.naturalWidth, bitmap.naturalHeight),
      categories,
    );
    if (!drafts.length) throw new Error('未识别到有效日期，请对照原图填写');
    return { drafts };
  };
  try {
    return await Promise.race([run(), failure]);
  } finally {
    finished = true;
    clearTimeout(timeout);
    signal.removeEventListener('abort', abort);
    await worker?.terminate();
  }
}

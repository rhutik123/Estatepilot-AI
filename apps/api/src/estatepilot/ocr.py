"""Run PDF rasterization and local OCR in a time-limited child process."""

import json
import sys

import pypdfium2 as pdfium
from rapidocr_onnxruntime import RapidOCR


def recognize(raw, numbers):
    engine = RapidOCR(intra_op_num_threads=2, inter_op_num_threads=1)
    result = {}
    with pdfium.PdfDocument(raw) as document:
        for number in numbers:
            page = document[number - 1]
            scale = min(2.0, 1800 / max(page.get_size()))
            bitmap = page.render(scale=scale)
            lines, _ = engine(bitmap.to_numpy())
            result[str(number)] = " ".join(text for _, text, score in lines or [] if score >= 0.8)
            bitmap.close()
            page.close()
    return result


if __name__ == "__main__":
    print(json.dumps(recognize(sys.stdin.buffer.read(), [int(n) for n in sys.argv[1:]])))

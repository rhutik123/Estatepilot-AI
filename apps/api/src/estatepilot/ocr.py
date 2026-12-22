"""Run PDF rasterization and local OCR in a time-limited child process."""

import json
import os
import re
import sys
from contextlib import ExitStack

import pypdfium2 as pdfium
from dotenv import dotenv_values
from rapidocr_onnxruntime import RapidOCR


def recognize(raw, numbers):
    packs = os.getenv("ESTATEPILOT_TESSDATA") or dotenv_values().get("ESTATEPILOT_TESSDATA")
    result = {}
    engine = None
    with ExitStack() as stack:
        native = None
        if packs:
            from tesserocr import PyTessBaseAPI

            native = stack.enter_context(PyTessBaseAPI(path=packs, lang="mar+hin+eng"))
            if not {"mar", "hin", "eng"}.issubset(native.GetLoadedLanguages()):
                raise RuntimeError("Incomplete OCR language packs")
        document = stack.enter_context(pdfium.PdfDocument(raw))
        for number in numbers:
            page = document[number - 1]
            scale = min(2.0, 1800 / max(page.get_size()))
            bitmap = page.render(scale=scale)
            try:
                if native:
                    native.SetImage(bitmap.to_pil())
                    text = native.GetUTF8Text()
                    if re.search(r"[\u0900-\u097f]", text):
                        result[str(number)] = text if native.MeanTextConf() >= 75 else ""
                        continue
                if engine is None:
                    engine = RapidOCR(intra_op_num_threads=2, inter_op_num_threads=1)
                lines, _ = engine(bitmap.to_numpy())
                result[str(number)] = " ".join(
                    text for _, text, score in lines or [] if score >= 0.8
                )
            finally:
                bitmap.close()
                page.close()
    return result


if __name__ == "__main__":
    print(json.dumps(recognize(sys.stdin.buffer.read(), [int(n) for n in sys.argv[1:]])))

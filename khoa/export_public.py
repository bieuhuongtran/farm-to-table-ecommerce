"""Export only the public OCOP snapshot. No database or credential access."""
import csv
import re
import sys
from html import escape
from pathlib import Path

import qrcode
from qrcode.image.svg import SvgPathImage

BASE = "https://mua-lanh-khoa.onrender.com/san-pham"
STYLE = """
*{box-sizing:border-box}body{margin:0;background:#f6f5ec;color:#163c30;font:17px/1.55 system-ui}
main{max-width:750px;margin:auto;padding:32px 20px}header{display:flex;align-items:center;
justify-content:space-between;border-bottom:1px solid #acc4b7;padding-bottom:16px}
a{color:#175a40;font-weight:600}header a{text-decoration:none}small{color:#506a60}
h1{font:600 clamp(30px,6vw,46px)/1.18 Georgia;margin:32px 0 14px}
article,li{background:white;border:1px solid #dae3d8;border-radius:16px;padding:20px}
article{margin:24px 0}ul{list-style:none;padding:0}li{margin-bottom:10px}
li a{display:block;text-decoration:none}li small{display:block;font-weight:400}
img{display:block;width:205px;max-width:100%;margin:auto}input{width:100%;padding:14px;
font:inherit;border:1px solid #8ca99a;border-radius:12px}footer{font-size:14px;margin:24px 0}
.qr{text-align:center}strong{display:block}p{overflow-wrap:anywhere}
"""


def export(folder):
    folder.mkdir(exist_ok=True)
    (folder / ".nojekyll").touch()
    (folder / "site.css").write_text(STYLE, encoding="utf8")
    with Path(__file__).with_name("data").joinpath("ocop_sonla_public.csv").open(encoding="utf8") as f:
        rows = list(csv.DictReader(f))

    def page(key, title, content):
        target = BASE if key == "index" else BASE + "/" + key
        qr = qrcode.make(target, image_factory=SvgPathImage, box_size=12)
        qr.save(str(folder / (key + ".svg")))
        redirect = "" if key == "index" else f'<meta http-equiv="refresh" content="0;url={target}">'
        html = f"""<!doctype html><html lang="vi"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
{redirect}<title>{title} · Mùa Lành</title><link rel="stylesheet" href="site.css">
<main><header><a href="./">☘ Mùa Lành</a><small>OCOP · Sơn La</small></header>
<h1>{title}</h1>{content}
<footer>Dự án học tập · Dữ liệu công khai ngày 14/02/2025.
Hồ sơ OCOP không xác nhận chứng nhận hữu cơ hay tình trạng hiện tại của lô hàng.</footer>
</main></html>"""
        (folder / (key + ".html")).write_text(html, encoding="utf8")

    items = []
    for row in rows:
        key = row["id"]
        assert re.fullmatch("OCOP-SL-[0-9]{4}", key)
        assert row["source_url"].startswith("https://data.sonla.gov.vn/")
        name, owner, url = (escape(row[k]) for k in ("name", "producer", "source_url"))
        items.append(f'<li><a href="{BASE}/{key}">{name}<small>{key} · {owner}</small></a><a href="{key}.svg" download>Tải QR sản phẩm</a></li>')
        page(key, name, f"""<small>Mã danh mục {key}</small>
<article><strong>Chủ thể OCOP</strong><p>{owner}</p>
<strong>Hồ sơ lô hàng</strong><p>Chưa có nhật ký canh tác và mã lô đã xác minh.</p>
<a href="{url}">Đối chiếu cổng dữ liệu Sơn La ↗</a></article>
<p><a href="{BASE}/{key}">Xem sản phẩm trên Mùa Lành</a></p>
<div class="qr"><img src="{key}.svg" alt="QR sản phẩm"><a href="{key}.svg" download>Tải QR sản phẩm</a></div>""")
    page("index", "Tra cứu sản phẩm", f"""<p>{len(rows)} sản phẩm từ Cổng dữ liệu mở tỉnh Sơn La.</p>
<input type="search" aria-label="Tìm kiếm" placeholder="Tên sản phẩm, mã hoặc chủ thể">
<p><a href="index.svg" download>Tải QR danh mục</a></p><ul>{''.join(items)}</ul>
<script>document.querySelector('input').oninput=function(){{
for(const item of document.querySelectorAll('li')) item.hidden=!item.textContent.toLowerCase().includes(this.value.trim().toLowerCase())
}}</script>""")


if __name__ == "__main__":
    export(Path(sys.argv[1]))

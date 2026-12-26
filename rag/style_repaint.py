"""根据个人照片生成古风形象：只参照五官，服装与氛围按性别提示词生成。"""

from __future__ import annotations

import base64
import mimetypes
import time
from pathlib import Path
from typing import Any

import httpx

from rag.config import DASHSCOPE_API_KEY, FIGURE_DIR
from rag.llm import AskError
from rag.media_upload import upload_public, with_oss_resolve

MALE_PROMPT = (
    "保留人物样貌特征。生成一张照片，仅显示腰部及以上，白色背景，正视前方。"
    "写实摄影风格，新中式极简美学，电影感人物定妆照，超高清8K分辨率，细腻的织物质感，视觉特征清晰。"
    "氛围静谧、雅致，略带忧郁。半身镜头，中心构图。"
    "一位俊美的古代少年男子，16-20岁，他面容清秀，眼神清澈，气质儒雅，"
    "突出人物细心机敏、富有洞察力的特质。"
    "他头戴一顶相对简单的明代式样的黑色官帽，身穿一件宝蓝色立领粗麻长袍，"
    "袍身有垂直的黄色亚麻绳饰条，宽大的袖子垂下。领口为蓝绿色。"
    "腰间束着一条简单相对宽大的黑色腰带。"
    "背景为饱和度较低的浅灰色，影棚质感，角色定妆造，电影级光照，"
    "采用柔和明亮的影棚布光，光线均匀，强调面部棱角和衣物褶皱纹理，"
    "色彩搭配以宝蓝色和翠绿色为主，形成鲜明又和谐的对比，点缀着黑、白、蓝绿色、黄等颜色。"
)

FEMALE_PROMPT = (
    "保留人物样貌特征。生成一张照片，仅显示腰部及以上，白色背景，正视前方。"
    "呈现一位美得令人屏息的年轻美女，身着一套极尽华丽的唐代风格汉服。"
    "整体色调以香槟金、薄荷绿及粉色为主。"
    "胸前、衣袖及长长的拖尾上，满布着繁密精致的金线刺绣，图案为孔雀与牡丹。"
    "衣裳由多层不同质感的真丝与欧根纱面料叠搭而成。"
    "发型采用精致传统的盘发造型，并饰以繁复的金质发簪、流苏及鲜花配饰。"
    "姿态优雅，双手轻柔交叠。光线柔和明亮，采用专业的影棚布光效果，背景为纯净的白色。"
    "8K分辨率，照片级写实，肌肤纹理超写实，呈现电影级人像质感与时尚摄影风格。"
)

FACE_PREFIX = (
    "严格保留参考照片中人物的五官、脸型、眉眼与神态，只参照面部样貌，"
    "不要复制原图的服装、发型、配饰与背景。"
)

NEGATIVE_PROMPT = (
    "变形五官, 换脸失败, 多人, 模糊, 低分辨率, 文字水印, 字幕, 现代服装, "
    "西装, 运动鞋, 夸张表情, 闭眼, 侧脸过偏, 多余手指"
)


def _require_key() -> str:
    if not DASHSCOPE_API_KEY.strip():
        raise AskError("请在 rag/.env 中配置 DASHSCOPE_API_KEY（阿里云百炼）。")
    return DASHSCOPE_API_KEY


def _as_data_url(path: Path) -> str:
    mime = mimetypes.guess_type(path.name)[0] or "image/jpeg"
    raw = base64.b64encode(path.read_bytes()).decode("ascii")
    return f"data:{mime};base64,{raw}"


def _prompt_for(gender: str) -> str:
    body = MALE_PROMPT if gender == "male" else FEMALE_PROMPT
    return f"{FACE_PREFIX}{body}"


def _poll(task_id: str, attempts: int = 80, interval: float = 3) -> dict[str, Any]:
    url = f"https://dashscope.aliyuncs.com/api/v1/tasks/{task_id}"
    headers = {
        "Authorization": f"Bearer {DASHSCOPE_API_KEY}",
        "Content-Type": "application/json",
    }
    for _ in range(attempts):
        response = httpx.get(url, headers=headers, timeout=30)
        data = response.json()
        status = data.get("output", {}).get("task_status")
        if status == "SUCCEEDED":
            return data
        if status == "FAILED":
            message = data.get("output", {}).get("message") or data.get("message") or data
            raise AskError(f"古风形象生成失败：{message}")
        time.sleep(interval)
    raise AskError("古风形象生成超时，请稍后再试。")


def _save_image_bytes(photo_path: Path, content: bytes) -> Path:
    out = FIGURE_DIR / f"{photo_path.stem}_ancient.png"
    out.write_bytes(content)
    return out


def _download_result(image_url: str, photo_path: Path) -> Path:
    image = httpx.get(image_url, timeout=120)
    image.raise_for_status()
    return _save_image_bytes(photo_path, image.content)


def _extract_task_image(result: dict[str, Any]) -> str:
    output = result.get("output") or {}
    results = output.get("results") or []
    if isinstance(results, list) and results:
        first = results[0]
        if isinstance(first, dict):
            return first.get("url") or first.get("orig_url") or ""
        return str(first)
    if isinstance(results, dict):
        return results.get("url") or ""
    return output.get("result_url") or ""


def detect_gender(photo_path: str | Path) -> str:
    """用视觉模型判断照片人物性别，返回 male / female。"""
    path = Path(photo_path)
    headers = with_oss_resolve(
        {
            "Authorization": f"Bearer {_require_key()}",
            "Content-Type": "application/json",
        }
    )
    payload = {
        "model": "qwen-vl-plus",
        "input": {
            "messages": [
                {
                    "role": "user",
                    "content": [
                        {"image": _as_data_url(path)},
                        {
                            "text": (
                                "判断照片中主要人物的生理性别。"
                                "只回答一个英文单词：male 或 female。"
                            )
                        },
                    ],
                }
            ]
        },
    }
    try:
        response = httpx.post(
            "https://dashscope.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation",
            headers=headers,
            json=payload,
            timeout=60,
        )
        data = response.json()
        text = (
            ((data.get("output") or {}).get("choices") or [{}])[0]
            .get("message", {})
            .get("content")
        )
        if isinstance(text, list):
            text = " ".join(str(item.get("text") or "") for item in text if isinstance(item, dict))
        raw = str(text or "").lower()
        if "female" in raw or "女" in raw:
            return "female"
        if "male" in raw or "男" in raw:
            return "male"
    except Exception:
        pass
    return "male"


def _generate_wanx_ref(photo_path: Path, prompt: str) -> Path:
    """万相垫图：参考照片五官，按提示词生成古风半身定妆照。"""
    ref_url = upload_public(photo_path, model="wanx-v1")
    payload = {
        "model": "wanx-v1",
        "input": {
            "prompt": prompt[:800],
            "negative_prompt": NEGATIVE_PROMPT[:500],
            "ref_img": ref_url,
        },
        "parameters": {
            "style": "<auto>",
            "size": "768*1152",
            "n": 1,
            "ref_strength": 0.42,
            "ref_mode": "repaint",
        },
    }
    response = httpx.post(
        "https://dashscope.aliyuncs.com/api/v1/services/aigc/image-generation/generation",
        headers=with_oss_resolve(
            {
                "Authorization": f"Bearer {_require_key()}",
                "Content-Type": "application/json",
                "X-DashScope-Async": "enable",
            }
        ),
        json=payload,
        timeout=60,
    )
    data = response.json()
    if response.status_code >= 400:
        raise AskError(f"提交古风形象任务失败：{data}")
    task_id = data.get("output", {}).get("task_id")
    if not task_id:
        raise AskError(f"古风形象任务没有返回 task_id：{data}")
    result = _poll(task_id)
    image_url = _extract_task_image(result)
    if not image_url:
        raise AskError(f"古风形象没有返回图片地址：{result}")
    return _download_result(image_url, photo_path)


def _generate_qwen_edit(photo_path: Path, prompt: str) -> Path:
    """通义千问图像编辑：在原脸上改服装与场景。"""
    payload = {
        "model": "qwen-image-edit-plus",
        "input": {
            "messages": [
                {
                    "role": "user",
                    "content": [
                        {"image": _as_data_url(photo_path)},
                        {"text": prompt},
                    ],
                }
            ]
        },
        "parameters": {"n": 1, "negative_prompt": NEGATIVE_PROMPT, "prompt_extend": True},
    }
    response = httpx.post(
        "https://dashscope.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation",
        headers={
            "Authorization": f"Bearer {_require_key()}",
            "Content-Type": "application/json",
        },
        json=payload,
        timeout=180,
    )
    data = response.json()
    if response.status_code >= 400:
        raise AskError(str(data))
    content = (
        ((data.get("output") or {}).get("choices") or [{}])[0]
        .get("message", {})
        .get("content")
    )
    image_url = ""
    if isinstance(content, list):
        for item in content:
            if not isinstance(item, dict):
                continue
            image_url = item.get("image") or item.get("url") or ""
            if image_url:
                break
    elif isinstance(content, dict):
        image_url = content.get("image") or content.get("url") or ""
    if not image_url:
        raise AskError(f"图像编辑没有返回图片：{str(data)[:400]}")
    if image_url.startswith("data:"):
        raw = image_url.split(",", 1)[-1]
        return _save_image_bytes(photo_path, base64.b64decode(raw))
    return _download_result(image_url, photo_path)


def normalize_gender(value: str | None) -> str:
    raw = (value or "").strip().lower()
    if raw in {"female", "女", "woman", "women"}:
        return "female"
    if raw in {"male", "男", "man", "men"}:
        return "male"
    return ""


def repaint_ancient(
    photo_path: str | Path,
    virtue: str = "温",
    gender: str = "",
) -> Path:
    del virtue  # 服装与氛围按性别提示词，不再用五德风格索引
    path = Path(photo_path)
    if not path.is_file():
        raise AskError("照片不存在。")
    gender = normalize_gender(gender) or detect_gender(path)
    prompt = _prompt_for(gender)
    last_error = None
    for generator in (_generate_qwen_edit, _generate_wanx_ref):
        try:
            return generator(path, prompt)
        except AskError as exc:
            last_error = exc
        except Exception as exc:  # noqa: BLE001
            last_error = AskError(str(exc))
    raise last_error or AskError("古风形象生成失败。")

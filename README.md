# 孔子之境 · 智启论语

纯中文版。这是一个本地运行的《论语》学习与创作平台。可以在书库里读典籍，按检索到的原文提问，和孔子及弟子对话，也可以把一段感想做成画像、诵读和短视频。

界面、问答和创作说明都使用中文。引用的古籍原文保持原样。

## 能做什么

- 典籍书库：阅读《论语》及注疏、礼记、史记等相关篇目
- 智能问答：治学、修心、修身三种答法，回答依据检索到的原文
- 先贤对话：孔门群聊，也可以单独和一位先贤说话
- 风骨创作：国风人设、诵读和短视频

问答和先贤对话使用 DeepSeek。嵌入在本机完成：Ollama 运行 `bge-m3`，向量存在带 pgvector 的 PostgreSQL 里。画像、语音和视频走阿里云百炼，需要另配 `DASHSCOPE_API_KEY`。

## 运行

需要 Docker Desktop、Python 3.10 或更高版本，以及 NVIDIA 显卡。嵌入模型要占用 GPU。

数据库和嵌入模型**不在**这个 Git 仓库里。两个压缩包都超过 GitHub 单文件 100MB 的限制：

- `rag/lunyu_pg.tar.gz`：恢复 PostgreSQL 数据卷
- `rag/lunyu_ollama.tar.gz`：恢复 Ollama 数据卷，里面是 `bge-m3`

如果用这两个压缩包恢复，不要再执行 `python -m rag ingest`。书已经在导出的数据库里。

```powershell
cd rag
copy .env.example .env
# 把 DeepSeek 密钥写进 DEEPSEEK_API_KEY。风骨创作还要写 DASHSCOPE_API_KEY。
# 等号两边不要空格，值不要加引号。

docker compose create
docker run --rm -v rag_lunyu_pg:/data -v ${PWD}:/backup alpine sh -c "tar -xzf /backup/lunyu_pg.tar.gz -C /data"
docker run --rm -v rag_lunyu_ollama:/data -v ${PWD}:/backup alpine sh -c "tar -xzf /backup/lunyu_ollama.tar.gz -C /data"
docker compose up -d
cd ..
pip install -r rag/requirements.txt
python -m rag serve
```

浏览器打开 [http://127.0.0.1:8787](http://127.0.0.1:8787)。`python -m rag serve` 要在项目根目录执行，不要在 `rag/` 里面执行。这个窗口要一直开着。

以后再打开时，先启动 Docker Desktop，然后：

```powershell
cd rag
docker compose up -d
cd ..
python -m rag serve
```

更完整的步骤见 [运行流程.md](运行流程.md)。

## 目录

- `web/`：网站页面
- `rag/`：接口、检索和模型调用
- `数据/`：书库阅读用的 Markdown
- `数据处理/`：文本整理脚本
- `运行流程.md`：从恢复数据到打开网站的步骤

## 密钥

`rag/.env` 只留在自己电脑上，不要提交，也不要发给别人。仓库里只有示例文件 `rag/.env.example`。

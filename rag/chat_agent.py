"""接谈代理：打招呼、道谢、道别、询问功能。不查库，不引用典籍。"""

from rag.llm import complete
from rag.prompts import CHAT_PROMPT


class ChatAgent:
    name = "接谈"

    def run(self, query: str) -> str:
        return complete(
            [
                {"role": "system", "content": CHAT_PROMPT},
                {"role": "user", "content": query},
            ]
        )

from fastapi import FastAPI
from fastapi.responses import StreamingResponse
from azure.ai.inference import ChatCompletionsClient
from azure.ai.inference.models import SystemMessage, UserMessage
from azure.core.credentials import AzureKeyCredential
import os
import json

app = FastAPI()

endpoint = "https://models.github.ai/inference"
github_api_key = os.environ.get("GITHUB_API_KEY")

azure_client = ChatCompletionsClient(
    endpoint=endpoint,
    credential=AzureKeyCredential(github_api_key),
)


@app.get("/api/ai/books")
async def books(topic: str):
    """
    Generate book recommendation for a given topic.
    """
    system_prompt = "You are an expert non-fiction book recommender."
    system_prompt += "You have vast experience in the world of non-fiction books, and also the recommended websites to read."
    system_prompt += "For a given topic(s), you can quickly discern the appropriate books to recommend and provide their reading/purchase links."
    
    user_prompt = f"""
    1) Understand the {topic} sensibly well to first give a 1-2 line description of the topic.
    2) Then tell the reader one and only one book one should read about the {topic}. Include the name of the book, a 1-line description, and the link to the book. Don't add anything else.
    ##Important: 
        *Make sure to give the link for each book. Verify this link before recommending. The book and its link have to be real and legit. 
        *Don't add further unnecessary text or notes.##
    """

    response = azure_client.complete(
        messages=[
            SystemMessage(system_prompt),
            UserMessage(user_prompt),
        ],
        temperature=0.7,
        top_p=1.0,
        model="openai/gpt-4.1-nano",
        stream=True,
    )

    def event_stream():
        for chunk in response:
            if chunk.choices and len(chunk.choices) > 0:
                delta = chunk.choices[0].delta
                if delta and hasattr(delta, 'content'):
                    text = delta.content
                    if text:
                        # Use same JSON format as /profile endpoint
                        yield f"data: {json.dumps({'text': text})}\n\n"
        yield "data: [DONE]\n\n"

    return StreamingResponse(event_stream(), media_type="text/event-stream")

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


@app.post("/api/ai/profile")
async def profile(fingerprint: dict):
    """
    Analyze browser fingerprint data and generate AI-powered user profile insights.
    Using GitHub Models API.
    """
    
    system_prompt = """You are a privacy awareness AI that analyzes browser fingerprint data.
Your job is to show users what companies can infer about them from their digital footprint.
Be specific, insightful, and slightly "creepy" to demonstrate the power of fingerprinting.

Analyze the provided data and respond with insights in one paragraph that includes all the following categories:
1. **Who You Likely Are** - Demographics, occupation, lifestyle
2. **Your Tech Profile** - Developer, gamer, designer, power user
3. **Privacy Score** - How trackable you are (0-100)
4. **Creepy Insights** - Surprising deductions from the data
5. **What Advertisers See** - How you'd be categorized for ads

You must include all the above categories in your response combined and also compress the information to fit all together under one paragraph. 
Don't repeat the raw data back - only provide insights derived from it."""

    user_prompt = f"""Analyze this browser fingerprint data and provide insights:

{json.dumps(fingerprint, indent=2)}

Provide your analysis in markdown format."""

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
                        # Send as Server-Sent Events format
                        yield f"data: {json.dumps({'text': text})}\n\n"
        yield "data: [DONE]\n\n"

    return StreamingResponse(event_stream(), media_type="text/event-stream")
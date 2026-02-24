from fastapi import FastAPI
from fastapi.responses import PlainTextResponse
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


@app.post("/api/ai/topics", response_class=PlainTextResponse)
async def topics(fingerprint: dict):
    """
    Generate 3 personalized topics based on fingerprint data.
    """
    system_prompt = """You are a long-term entrepreneur and enthusiast. 
    You are tasked with coming up with unique topics that is useful for remaining of twenty-first century for a reader with personalised fingerprint data.
    The current year is 2026. You inspect the current trends and future prediction to manifest surreal topics.
    Only give as many topic names as asked by the user, each topic in two to three words.
    Give your output with the format ['topic1', 'topic2', 'topic3'] and nothing else."""
    
    user_prompt = f"""
    Come up with three unique topics that is useful for remaining of twenty-first century for a reader with personalised fingerprint data.
    {json.dumps(fingerprint, indent=2)}
    """
    
    response = azure_client.complete(
        messages=[
            SystemMessage(system_prompt),
            UserMessage(user_prompt),
        ],
        temperature=1.0,
        top_p=1.0,
        model="openai/gpt-4.1-nano"
    )
    
    return response.choices[0].message.content

import json
import os

INTENTS = {
    "shortage":"Which products will run out within {days} days?",
    "declining":"Show products with declining demand.",
    "warehouse":"Which warehouse has the highest stock value?",
    "supplier":"Which supplier deliveries are delayed?",
    "reorder":"Which products should we reorder?",
    "report":"Generate an inventory report.",
    "value":"What is the total inventory value?",
    "unknown":""
}

def available():
    return bool(os.getenv("OPENAI_API_KEY"))

def interpret(question):
    """Map a question to a supported workspace query. Return None when unavailable."""
    if not available(): return None
    from openai import OpenAI
    schema={"type":"object","properties":{
        "intent":{"type":"string","enum":list(INTENTS)},
        "days":{"type":"integer"}},
        "required":["intent","days"],"additionalProperties":False}
    try:
        client=OpenAI(timeout=12.0,max_retries=1)
        result=client.responses.create(model=os.getenv("OPENAI_MODEL","gpt-6.3-astra"),
            store=False, input=[
                {"role":"system","content":"Classify the inventory question into one supported intent. Use unknown for other questions. Extract the requested number of days, or 15 when absent."},
                {"role":"user","content":question}],
            text={"format":{"type":"json_schema","name":"inventory_intent","schema":schema,"strict":True}},
            max_output_tokens=200)
        parsed=json.loads(result.output_text)
        intent=parsed.get("intent")
        if intent not in INTENTS or intent=="unknown": return None
        days=max(1,min(90,int(parsed.get("days",15))))
        return INTENTS[intent].format(days=days)
    except Exception:
        return None


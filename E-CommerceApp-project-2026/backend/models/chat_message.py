
from db import db
from sqlalchemy import ForeignKey, CheckConstraint


class ChatMessageModel(db.Model):

    __tablename__ = "chat_message"

    message_id = db.Column(db.Integer,primary_key=True,autoincrement=True)

    conversation_id = db.Column(db.Integer,ForeignKey("conversation.conversation_id"),nullable=False)

    role = db.Column(db.String(20),nullable=False)

    content = db.Column(db.Text,nullable=False)

    products_json = db.Column(db.Text,nullable=True)

    created_at = db.Column(db.DateTime,nullable=False,server_default=db.func.getdate())

    conversation = db.relationship("ConversationModel",back_populates="messages")

    __table_args__ = (
        CheckConstraint(
            "role IN ('user', 'assistant', 'tool')",
            name="ck_chatmessage_role"
        ),
    )
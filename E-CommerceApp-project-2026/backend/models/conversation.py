
from db import db
from sqlalchemy import CheckConstraint, ForeignKey


class ConversationModel(db.Model):

    __tablename__ = "conversation"

    conversation_id = db.Column(db.Integer,primary_key=True,autoincrement=True)

    user_id = db.Column(db.Integer,ForeignKey("users.user_id"),nullable=True)

    guest_token = db.Column(db.String(255),nullable=True)

    created_at = db.Column(db.DateTime,nullable=False,server_default=db.func.getdate())

    updated_at = db.Column(db.DateTime,nullable=False,server_default=db.func.getdate(),onupdate=db.func.getdate())

    user = db.relationship("UserModel",backref="conversations")

    messages = db.relationship("ChatMessageModel",back_populates="conversation",cascade="all, delete-orphan",order_by="ChatMessageModel.created_at"
)

    __table_args__ = (
        CheckConstraint(
            "user_id IS NOT NULL OR guest_token IS NOT NULL",
            name="ck_conversation_owner"
        ),
    )

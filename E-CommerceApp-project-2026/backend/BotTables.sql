CREATE TABLE conversation (
    conversation_id INT IDENTITY(1,1) PRIMARY KEY,
    user_id INT NULL,
    guest_token NVARCHAR(255) NULL,
    created_at DATETIME2 NOT NULL DEFAULT GETDATE(),
    updated_at DATETIME2 NOT NULL DEFAULT GETDATE(),

    CONSTRAINT fk_conversation_user
        FOREIGN KEY (user_id)
        REFERENCES [users](user_id),

    CONSTRAINT ck_conversation_owner
        CHECK (
            user_id IS NOT NULL OR guest_token IS NOT NULL
        )
);


CREATE TABLE chat_message (
    message_id INT IDENTITY(1,1) PRIMARY KEY,
    conversation_id INT NOT NULL,
    role VARCHAR(20) NOT NULL,
    content NVARCHAR(MAX) NOT NULL,
    products_json NVARCHAR(MAX) NULL,
    created_at DATETIME2 NOT NULL DEFAULT GETDATE(),

    CONSTRAINT fk_chatmessage_conversation
        FOREIGN KEY (conversation_id)
        REFERENCES conversation(conversation_id),

    CONSTRAINT ck_chatmessage_role
        CHECK (Role IN ('user', 'assistant', 'tool'))
);



CREATE INDEX ix_conversation_user_id
ON conversation(user_id);


CREATE INDEX ix_conversation_guest_token
ON conversation(guest_token);


CREATE INDEX ix_chatmessage_conversation_id_created_at
ON chat_message(conversation_id, created_at); 


USE TechTraders_tgdb;

SELECT * FROM conversation
SELECT * FROM chat_message

TRUNCATE TABLE chat_message
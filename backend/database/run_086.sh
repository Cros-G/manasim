#!/bin/bash
cd /Users/gongqipeng/Desktop/chatbot-demo/backend/database
sqlite3 chatbot.db < migrations/086_insert_info_extractor_english.sql
echo "Migration 086 result:"
sqlite3 chatbot.db "SELECT id, name, language FROM manasim_prompts WHERE prompt_type = 'info_extractor';"


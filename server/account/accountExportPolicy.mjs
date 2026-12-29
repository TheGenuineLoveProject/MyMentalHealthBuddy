// Explicit reviewed columns only. Never derive export fields from a live row or SELECT *.
export const ACCOUNT_EXPORT_POLICY = Object.freeze(
[
  {
    "section": "user",
    "table": "users",
    "ownerColumn": "id",
    "fields": {
      "id": "id",
      "email": "email",
      "name": "name",
      "createdAt": "created_at",
      "updatedAt": "updated_at",
      "timezone": "timezone"
    }
  },
  {
    "section": "moods",
    "table": "moods",
    "ownerColumn": "user_id",
    "fields": {
      "id": "id",
      "userId": "user_id",
      "rating": "rating",
      "content": "content",
      "createdAt": "created_at",
      "score": "score",
      "note": "note",
      "emotion": "emotion",
      "energyLevel": "energy_level",
      "sleepQuality": "sleep_quality",
      "activities": "activities",
      "triggers": "triggers",
      "weather": "weather",
      "location": "location"
    }
  },
  {
    "section": "journals",
    "table": "journals",
    "ownerColumn": "user_id",
    "fields": {
      "id": "id",
      "userId": "user_id",
      "title": "title",
      "text": "text",
      "mood": "mood",
      "createdAt": "created_at",
      "updatedAt": "updated_at"
    }
  },
  {
    "section": "aiMessages",
    "table": "ai_messages",
    "ownerColumn": "user_id",
    "fields": {
      "id": "id",
      "userId": "user_id",
      "sessionId": "session_id",
      "role": "role",
      "content": "content",
      "flowType": "flow_type",
      "isCrisis": "is_crisis",
      "createdAt": "created_at"
    }
  },
  {
    "section": "userPreferences",
    "table": "user_preferences",
    "ownerColumn": "user_id",
    "fields": {
      "id": "id",
      "userId": "user_id",
      "onboardingCompleted": "onboarding_completed",
      "wellnessGoals": "wellness_goals",
      "supportMode": "support_mode",
      "reminderTime": "reminder_time",
      "reminderDays": "reminder_days",
      "disclaimerAccepted": "disclaimer_accepted",
      "disclaimerAcceptedAt": "disclaimer_accepted_at",
      "theme": "theme",
      "notifications": "notifications",
      "createdAt": "created_at",
      "updatedAt": "updated_at"
    }
  },
  {
    "section": "gratitudeEntries",
    "table": "gratitude_entries",
    "ownerColumn": "user_id",
    "fields": {
      "id": "id",
      "userId": "user_id",
      "prompt": "prompt",
      "response": "response",
      "createdAt": "created_at"
    }
  },
  {
    "section": "userFavorites",
    "table": "user_favorites",
    "ownerColumn": "user_id",
    "fields": {
      "id": "id",
      "userId": "user_id",
      "itemType": "item_type",
      "itemContent": "item_content",
      "createdAt": "created_at"
    }
  },
  {
    "section": "therapySessions",
    "table": "therapy_sessions",
    "ownerColumn": "user_id",
    "fields": {
      "id": "id",
      "userId": "user_id",
      "flowType": "flow_type",
      "createdAt": "created_at",
      "updatedAt": "updated_at"
    }
  },
  {
    "section": "toolSessions",
    "table": "tool_sessions",
    "ownerColumn": "user_id",
    "fields": {
      "id": "id",
      "userId": "user_id",
      "toolName": "tool_name",
      "durationSeconds": "duration_seconds",
      "xpEarned": "xp_earned",
      "completedAt": "completed_at"
    }
  },
  {
    "section": "userProgress",
    "table": "user_progress",
    "ownerColumn": "user_id",
    "fields": {
      "id": "id",
      "userId": "user_id",
      "totalXp": "total_xp",
      "level": "level",
      "currentStreak": "current_streak",
      "longestStreak": "longest_streak",
      "lastActivityDate": "last_activity_date",
      "toolsUsedToday": "tools_used_today",
      "totalToolsUsed": "total_tools_used",
      "totalSessionMinutes": "total_session_minutes",
      "createdAt": "created_at",
      "updatedAt": "updated_at"
    }
  },
  {
    "section": "dailyQuests",
    "table": "daily_quests",
    "ownerColumn": "user_id",
    "fields": {
      "id": "id",
      "userId": "user_id",
      "questType": "quest_type",
      "title": "title",
      "description": "description",
      "targetCount": "target_count",
      "currentCount": "current_count",
      "xpReward": "xp_reward",
      "isCompleted": "is_completed",
      "expiresAt": "expires_at",
      "createdAt": "created_at"
    }
  },
  {
    "section": "biometricConnections",
    "table": "biometric_connections",
    "ownerColumn": "user_id",
    "fields": {
      "id": "id",
      "userId": "user_id",
      "deviceSource": "device_source",
      "status": "status",
      "lastSyncAt": "last_sync_at",
      "createdAt": "created_at",
      "updatedAt": "updated_at"
    }
  },
  {
    "section": "biometricReadings",
    "table": "biometric_readings",
    "ownerColumn": "user_id",
    "fields": {
      "id": "id",
      "userId": "user_id",
      "deviceSource": "device_source",
      "metricType": "metric_type",
      "value": "value",
      "unit": "unit",
      "qualityScore": "quality_score",
      "recordedAt": "recorded_at",
      "ingestedAt": "ingested_at"
    }
  },
  {
    "section": "deletionRequests",
    "table": "account_deletion_requests",
    "ownerColumn": "user_id",
    "fields": {
      "id": "id",
      "userId": "user_id",
      "status": "status",
      "createdAt": "created_at",
      "updatedAt": "updated_at"
    }
  }
].map(entry => Object.freeze({ ...entry, fields: Object.freeze(entry.fields) })));

export const ACCOUNT_EXPORT_SCOPE = Object.freeze({
  version: 2,
  completeness: "partial",
  databaseConsistency: "single read-only repeatable-read snapshot",
  conversationConsistency: "separate durable database snapshot; legacy files are imported once under an account lock",
  omissions: Object.freeze([
    "Other saved tools, reflections, authored community content and private-history stores require separate inventory review.",
    "Email-only lead, newsletter and feedback records require independently verified ownership.",
    "Authentication credentials, token material, provider/error metadata and operational receipts are excluded.",
    "Opaque preference/tool/biometric metadata, provider-held records, billing history, audit and backup records are not included."
  ])
});

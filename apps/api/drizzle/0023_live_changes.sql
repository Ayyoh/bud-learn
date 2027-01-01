-- Announces on the channel "changes" that something of a student changed, as "<topic> <user id>". The API passes it on to
-- their open pages. The first argument of a trigger is the topic, the others are the columns with the students it concerns.
CREATE FUNCTION announce_change() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  student text;
BEGIN
  FOR i IN 1 .. TG_NARGS - 1 LOOP
    IF TG_OP <> 'INSERT' THEN
      EXECUTE format('SELECT ($1).%I', TG_ARGV[i]) INTO student USING OLD;
      IF student IS NOT NULL THEN PERFORM pg_notify('changes', TG_ARGV[0] || ' ' || student); END IF;
    END IF;
    IF TG_OP <> 'DELETE' THEN
      EXECUTE format('SELECT ($1).%I', TG_ARGV[i]) INTO student USING NEW;
      IF student IS NOT NULL THEN PERFORM pg_notify('changes', TG_ARGV[0] || ' ' || student); END IF;
    END IF;
  END LOOP;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER announce_change AFTER UPDATE OF name ON "user" FOR EACH ROW EXECUTE FUNCTION announce_change('account', 'id');
--> statement-breakpoint
CREATE TRIGGER announce_change AFTER INSERT OR UPDATE OR DELETE ON "learner_profile" FOR EACH ROW EXECUTE FUNCTION announce_change('profile', 'user_id');
--> statement-breakpoint
CREATE TRIGGER announce_change AFTER UPDATE OF username, listed, show_online, takes_requests ON "username" FOR EACH ROW EXECUTE FUNCTION announce_change('friends', 'user_id');
--> statement-breakpoint
CREATE TRIGGER announce_change AFTER INSERT OR UPDATE OR DELETE ON "friendship" FOR EACH ROW EXECUTE FUNCTION announce_change('friends', 'user_id', 'friend_id');
--> statement-breakpoint
CREATE TRIGGER announce_change AFTER INSERT OR UPDATE OR DELETE ON "block" FOR EACH ROW EXECUTE FUNCTION announce_change('friends', 'user_id', 'blocked_id');
--> statement-breakpoint
CREATE TRIGGER announce_change AFTER INSERT OR UPDATE OR DELETE ON "notification" FOR EACH ROW EXECUTE FUNCTION announce_change('notifications', 'user_id');
--> statement-breakpoint
CREATE TRIGGER announce_change AFTER INSERT OR UPDATE OR DELETE ON "shared_set" FOR EACH ROW EXECUTE FUNCTION announce_change('sharing', 'user_id');
--> statement-breakpoint
CREATE TRIGGER announce_change AFTER INSERT OR DELETE OR UPDATE OF outcome ON "battle_player" FOR EACH ROW EXECUTE FUNCTION announce_change('battles', 'user_id');
--> statement-breakpoint
CREATE TRIGGER announce_change AFTER INSERT OR UPDATE OR DELETE ON "battle_rating" FOR EACH ROW EXECUTE FUNCTION announce_change('battles', 'user_id');
--> statement-breakpoint
CREATE TRIGGER announce_change AFTER INSERT OR UPDATE OR DELETE ON "study_set" FOR EACH ROW EXECUTE FUNCTION announce_change('study', 'user_id');
--> statement-breakpoint
CREATE TRIGGER announce_change AFTER INSERT OR UPDATE OR DELETE ON "quiz_attempt" FOR EACH ROW EXECUTE FUNCTION announce_change('study', 'user_id');
--> statement-breakpoint
CREATE TRIGGER announce_change AFTER INSERT OR UPDATE OR DELETE ON "document" FOR EACH ROW EXECUTE FUNCTION announce_change('documents', 'user_id');
--> statement-breakpoint
CREATE TRIGGER announce_change AFTER INSERT OR UPDATE OR DELETE ON "subject" FOR EACH ROW EXECUTE FUNCTION announce_change('subjects', 'user_id');
--> statement-breakpoint
CREATE TRIGGER announce_change AFTER INSERT OR UPDATE OR DELETE ON "conversation" FOR EACH ROW EXECUTE FUNCTION announce_change('conversations', 'user_id');
--> statement-breakpoint
CREATE TRIGGER announce_change AFTER INSERT OR UPDATE OR DELETE ON "study_schedule" FOR EACH ROW EXECUTE FUNCTION announce_change('planner', 'user_id');
--> statement-breakpoint
CREATE TRIGGER announce_change AFTER INSERT OR UPDATE OR DELETE ON "study_task" FOR EACH ROW EXECUTE FUNCTION announce_change('planner', 'user_id');
--> statement-breakpoint
CREATE TRIGGER announce_change AFTER INSERT OR UPDATE OR DELETE ON "calendar_note" FOR EACH ROW EXECUTE FUNCTION announce_change('planner', 'user_id');
--> statement-breakpoint
CREATE TRIGGER announce_change AFTER INSERT OR UPDATE OR DELETE ON "drawing" FOR EACH ROW EXECUTE FUNCTION announce_change('drawings', 'user_id');
--> statement-breakpoint
CREATE TRIGGER announce_change AFTER INSERT OR UPDATE OR DELETE ON "study_day" FOR EACH ROW EXECUTE FUNCTION announce_change('rewards', 'user_id');
--> statement-breakpoint
CREATE TRIGGER announce_change AFTER INSERT OR UPDATE OR DELETE ON "wallet" FOR EACH ROW EXECUTE FUNCTION announce_change('rewards', 'user_id');
--> statement-breakpoint
CREATE TRIGGER announce_change AFTER INSERT OR UPDATE OR DELETE ON "unlocked_achievement" FOR EACH ROW EXECUTE FUNCTION announce_change('rewards', 'user_id');
--> statement-breakpoint
CREATE TRIGGER announce_change AFTER INSERT OR UPDATE OR DELETE ON "streak_freeze" FOR EACH ROW EXECUTE FUNCTION announce_change('rewards', 'user_id');
--> statement-breakpoint
CREATE TRIGGER announce_change AFTER INSERT OR UPDATE OR DELETE ON "showcase" FOR EACH ROW EXECUTE FUNCTION announce_change('look', 'user_id');
--> statement-breakpoint
CREATE TRIGGER announce_change AFTER INSERT OR UPDATE OR DELETE ON "student_look" FOR EACH ROW EXECUTE FUNCTION announce_change('look', 'user_id');
--> statement-breakpoint
CREATE TRIGGER announce_change AFTER INSERT OR UPDATE OR DELETE ON "owned_item" FOR EACH ROW EXECUTE FUNCTION announce_change('look', 'user_id');
--> statement-breakpoint
CREATE TRIGGER announce_change AFTER INSERT OR UPDATE OR DELETE ON "picture" FOR EACH ROW EXECUTE FUNCTION announce_change('look', 'user_id');
--> statement-breakpoint
CREATE TRIGGER announce_change AFTER INSERT OR DELETE ON "battle_queue" FOR EACH ROW EXECUTE FUNCTION announce_change('challenges', 'user_id', 'challenged_id');
--> statement-breakpoint
-- Whoever waits for a battle is updated every moment, only to say that they are still there.
CREATE TRIGGER announce_change_of_mind AFTER UPDATE ON "battle_queue" FOR EACH ROW WHEN ((OLD.challenged_id, OLD.subject, OLD.code, OLD.declined) IS DISTINCT FROM (NEW.challenged_id, NEW.subject, NEW.code, NEW.declined)) EXECUTE FUNCTION announce_change('challenges', 'user_id', 'challenged_id');

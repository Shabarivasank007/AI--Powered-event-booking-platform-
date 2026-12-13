import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from event_filters import Filters
from main import app
from organizer_qa import FAQAnswer, Group, Groups, Replies, Reply


class AIServiceTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)
        self.questions = [{"id": 1, "question": "When do doors open?"}, {"id": 2, "question": "Is parking available?"}]

    @patch("event_filters.generate")
    def test_filters_map_to_api_fields(self, generate):
        generate.return_value = Filters(
            name=None, venue=None, category="music", from_date="2026-12-16",
            until="2026-12-17", min_price_cents=None, max_price_cents=499999,
        )
        response = self.client.post("/filters", json={"prompt": "Music under 5000 Wednesday", "today": "2026-12-11"})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["from"], "2026-12-16")
        self.assertEqual(response.json()["max_price_cents"], 499999)

    @patch("organizer_qa.generate")
    def test_groups_preserve_original_ids_once(self, generate):
        generate.return_value = Groups(groups=[Group(question="Door time", ids=[1, 1, 99])])
        response = self.client.post("/group", json={"questions": self.questions})
        self.assertEqual(response.status_code, 200)
        self.assertEqual([group["ids"] for group in response.json()["groups"]], [[1], [2]])

    @patch("organizer_qa.generate")
    def test_draft_discards_unknown_and_empty_answers(self, generate):
        generate.return_value = Replies(replies=[
            Reply(id=99, answer="Wrong event"), Reply(id=1, answer="Doors open at 5:30."),
            Reply(id=2, answer=" "),
        ])
        response = self.client.post("/draft", json={"questions": self.questions, "reply": "Doors open at 5:30."})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["replies"], [{"id": 1, "answer": "Doors open at 5:30."}])

    @patch("organizer_qa.generate")
    def test_faq_discards_unknown_source(self, generate):
        generate.return_value = FAQAnswer(answer="Free parking", source="approved_reply", question_id=999)
        response = self.client.post("/faq", json={"question": "Parking?", "notes": "", "answers": []})
        self.assertEqual(response.status_code, 200)
        self.assertIsNone(response.json()["answer"])

    @patch("organizer_qa.generate")
    def test_combined_reply_maps_answers_by_id_and_leaves_other_questions_open(self, generate):
        questions = self.questions + [{"id": 3, "question": "Is there a dress code?"}]
        reply = "Doors open at 5:30. Parking is available behind the venue."
        generate.return_value = Replies(replies=[
            Reply(id=2, answer="Behind the venue."),
            Reply(id=1, answer="Doors open at 5:30."),
            Reply(id=1, answer="Duplicate"),
        ])
        response = self.client.post("/draft", json={"questions": questions, "reply": reply})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["replies"], [
            {"id": 2, "answer": "Behind the venue."},
            {"id": 1, "answer": "Doors open at 5:30."},
        ])
        self.assertEqual(generate.call_args.args[2], {"questions": questions, "reply": reply})

    @patch("organizer_qa.generate")
    def test_faq_retrieves_relevant_approved_answer_before_calling_model(self, generate):
        answers = [{"id": i, "question": "What time do doors open?", "answer": "5:30"} for i in range(1, 7)]
        answers.append({"id": 7, "question": "Parking?", "answer": "Behind the venue."})
        generate.return_value = FAQAnswer(answer="Behind the venue.", source="approved_reply", question_id=7)
        response = self.client.post("/faq", json={"question": "Parking?", "notes": "", "answers": answers})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), generate.return_value.model_dump())
        retrieved = generate.call_args.args[2]["answers"]
        self.assertEqual(len(retrieved), 5)
        self.assertEqual(retrieved[0]["id"], 7)

    @patch("event_filters.generate")
    def test_oversized_search_is_rejected_before_calling_model(self, generate):
        response = self.client.post("/filters", json={"prompt": "x" * 501, "today": "2026-12-11"})
        self.assertEqual(response.status_code, 422)
        generate.assert_not_called()


    @patch("organizer_qa.generate")
    def test_question_batch_over_limit_is_rejected_before_model_call(self, generate):
        questions = [{"id": i, "question": "When do doors open?"} for i in range(51)]
        response = self.client.post("/group", json={"questions": questions})
        self.assertEqual(response.status_code, 422)
        generate.assert_not_called()

    @patch("organizer_qa.generate")
    def test_faq_strips_question_id_when_answer_comes_from_organizer_notes(self, generate):
        generate.return_value = FAQAnswer(answer="Use the east gate.", source="organizer_notes", question_id=15)
        response = self.client.post("/faq", json={
            "question": "Which gate?", "notes": "Use the east gate.", "answers": []
        })
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {
            "answer": "Use the east gate.", "source": "organizer_notes", "question_id": None
        })

    @patch("organizer_qa.generate")
    def test_faq_discards_organizer_notes_citation_when_notes_are_blank(self, generate):
        generate.return_value = FAQAnswer(answer="Use the east gate.", source="organizer_notes", question_id=None)
        response = self.client.post("/faq", json={"question": "Which gate?", "notes": "  ", "answers": []})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"answer": None, "source": None, "question_id": None})


if __name__ == "__main__":
    unittest.main()

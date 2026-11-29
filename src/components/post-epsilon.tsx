import { addDoc, collection } from "firebase/firestore";
import { useState } from "react";
import { styled } from "styled-components";
import { auth, db } from "../firebase";
import AttachProblemWidget from "./attach-problem-widget";
import { appendProblemLink } from "../game/attachable-problems";


const Form = styled.form`
  display: flex;
  flex-direction: column;
  gap: 10px;
  align-items: flex-start;
  position: absolute;
  left: 50px;
  top : 80px;
`;



const TextArea = styled.textarea`
  border: 2px solid white;
  padding: 20px;
  border-radius: 20px;
  font-size: 16px;
  color: white;
  background-color: black;
  width: 150%;
  resize: none;
  font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto,
    Oxygen, Ubuntu, Cantarell, "Open Sans", "Helvetica Neue", sans-serif;
  &::placeholder {
    font-size: 16px;
  }
  &:focus {
    outline: none;
    border-color: #1d9bf0;
  }
`;
const SubmitBtn = styled.input`
  background-color: #1d9bf0;
  color: white;
  border: none;
  padding: 10px 0px;
  border-radius: 20px;
  font-size: 16px;
  cursor: pointer;
  &:hover,
  &:active {
    opacity: 0.9;
  }
`;

export default function PostEpsilonForm() {
  const [isLoading, setLoading] = useState(false);
  const [epsilon, setEpsilon] = useState("");
  const onChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setEpsilon(e.target.value);
  };
  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const user = auth.currentUser;
    if (!user || isLoading || epsilon === "" || epsilon.length > 1024) return;
    try {
      setLoading(true);
      await addDoc(collection(db, "epsilons"), {
        context: epsilon,
        timestamp: new Date().toLocaleString("ko-KR", { 
          timeZone: "Asia/Seoul", 
          hour12: true 
        }) + " UTC+9",
        authoruid: user.uid,
      });
      
      setEpsilon("");
    } catch (e) {
      console.log(e);
    } finally {
      setLoading(false);
    }
  };
  return (
    <Form onSubmit={onSubmit}>
      <TextArea
        required
        rows={5}
        maxLength={1024}
        onChange={onChange}
        value={epsilon}
        placeholder="What is happening?!"
      />
      <AttachProblemWidget onAttach={(problem) => setEpsilon((current) => appendProblemLink(current, problem))} />
      <SubmitBtn
        type="submit"
        value={isLoading ? "Posting..." : "Post Epsilon"}
      />
    </Form>
  );
}

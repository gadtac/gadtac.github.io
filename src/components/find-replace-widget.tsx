import React, { useEffect, useRef } from "react";
import styled from "styled-components";

const WidgetContainer = styled.div`
  position: absolute;
  top: 12px;
  right: 24px;
  z-index: 1000;
  background-color: #252526;
  border: 1px solid #454545;
  border-radius: 6px;
  padding: 6px 8px;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.6);
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 360px;
  color: #cccccc;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  font-size: 13px;
`;

const Row = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;
`;

const InputWrapper = styled.div`
  position: relative;
  flex: 1;
  display: flex;
  align-items: center;
`;

const StyledInput = styled.input`
  width: 100%;
  background-color: #3c3c3c;
  border: 1px solid #3c3c3c;
  color: #ffffff;
  padding: 4px 60px 4px 8px;
  border-radius: 2px;
  font-size: 12px;
  outline: none;

  &:focus {
    border-color: #007acc;
  }
`;

const MatchCount = styled.span`
  position: absolute;
  right: 6px;
  font-size: 11px;
  color: #aaaaaa;
  pointer-events: none;
`;

const ButtonGroup = styled.div`
  display: flex;
  align-items: center;
  gap: 2px;
`;

const IconButton = styled.button`
  background: transparent;
  border: none;
  color: #cccccc;
  cursor: pointer;
  padding: 3px 6px;
  border-radius: 3px;
  font-size: 12px;
  display: flex;
  align-items: center;
  justify-content: center;

  &:hover {
    background-color: #3a3d41;
    color: #ffffff;
  }

  &:disabled {
    opacity: 0.3;
    cursor: default;
    background: transparent;
  }
`;

const ToggleButton = styled(IconButton)<{ $active?: boolean }>`
  background-color: ${(props) => (props.$active ? "#04395e" : "transparent")};
  color: ${(props) => (props.$active ? "#ffffff" : "#cccccc")};
  border: 1px solid ${(props) => (props.$active ? "#007fd4" : "transparent")};
`;

interface FindReplaceWidgetProps {
  findText: string;
  setFindText: (val: string) => void;
  replaceText: string;
  setReplaceText: (val: string) => void;
  matches: number[];
  currentIndex: number;
  onNext: () => void;
  onPrev: () => void;
  onReplace: () => void;
  onReplaceAll: () => void;
  onClose: () => void;
  showReplace: boolean;
  setShowReplace: (val: boolean | ((prev: boolean) => boolean)) => void;
  isCaseSensitive: boolean;
  setIsCaseSensitive: (val: boolean | ((prev: boolean) => boolean)) => void;
}

export default function FindReplaceWidget({
  findText,
  setFindText,
  replaceText,
  setReplaceText,
  matches,
  currentIndex,
  onNext,
  onPrev,
  onReplace,
  onReplaceAll,
  onClose,
  showReplace,
  setShowReplace,
  isCaseSensitive,
  setIsCaseSensitive,
}: FindReplaceWidgetProps) {
  const findInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    findInputRef.current?.focus();
    findInputRef.current?.select();
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      onClose();
    } else if (e.key === "Enter") {
      if (e.shiftKey) onPrev();
      else onNext();
    }
  };

  return (
    <WidgetContainer onKeyDown={handleKeyDown}>
      <Row>
        <IconButton onClick={() => setShowReplace((prev) => !prev)} title="Toggle Replace">
          {showReplace ? "▼" : "▶"}
        </IconButton>
        <InputWrapper>
          <StyledInput
            ref={findInputRef}
            placeholder="Find"
            value={findText}
            onChange={(e) => setFindText(e.target.value)}
          />
          <MatchCount>
            {findText ? (matches.length > 0 ? `${currentIndex + 1} of ${matches.length}` : "No results") : ""}
          </MatchCount>
        </InputWrapper>
        <ButtonGroup>
          <ToggleButton
            $active={isCaseSensitive}
            onClick={() => setIsCaseSensitive((prev) => !prev)}
            title="Match Case"
          >
            Aa
          </ToggleButton>
          <IconButton onClick={onPrev} disabled={matches.length === 0} title="Previous Match (Shift+Enter)">
            ↑
          </IconButton>
          <IconButton onClick={onNext} disabled={matches.length === 0} title="Next Match (Enter)">
            ↓
          </IconButton>
          <IconButton onClick={onClose} title="Close (Escape)">
            ✕
          </IconButton>
        </ButtonGroup>
      </Row>

      {showReplace && (
        <Row style={{ paddingLeft: "22px" }}>
          <InputWrapper>
            <StyledInput
              placeholder="Replace"
              value={replaceText}
              onChange={(e) => setReplaceText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") onReplace();
              }}
            />
          </InputWrapper>
          <ButtonGroup>
            <IconButton onClick={onReplace} disabled={matches.length === 0} title="Replace">
              ⇄
            </IconButton>
            <IconButton onClick={onReplaceAll} disabled={matches.length === 0} title="Replace All">
              All
            </IconButton>
          </ButtonGroup>
        </Row>
      )}
    </WidgetContainer>
  );
}
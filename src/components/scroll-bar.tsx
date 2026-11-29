import { createGlobalStyle } from "styled-components";

const ScrollBarStyles = createGlobalStyle`
  * {
    scrollbar-color: #2c7a7b #0a1517;
    scrollbar-width: thin;
  }

  ::-webkit-scrollbar {
    width: 14px;
    height: 14px;
  }

  ::-webkit-scrollbar-track {
    background: #0a1517;
    border: 1px solid #1d4245;
    box-shadow: inset 0 0 0 3px #071012;
  }

  ::-webkit-scrollbar-thumb {
    background: linear-gradient(135deg, #46a6a2 0 48%, #2c7a7b 48% 100%);
    border: 3px solid #0a1517;
    border-radius: 7px;
    min-height: 36px;
  }

  ::-webkit-scrollbar-thumb:hover {
    background: linear-gradient(135deg, #72c9c1 0 48%, #399491 48% 100%);
  }

  ::-webkit-scrollbar-corner {
    background: #0a1517;
  }

  ::-webkit-scrollbar-button:single-button {
    display: block;
    background-color: #10282b;
    background-position: center;
    background-repeat: no-repeat;
    background-size: 7px 7px;
  }

  ::-webkit-scrollbar-button:single-button:hover {
    background-color: #1d5558;
  }

  ::-webkit-scrollbar-button:single-button:vertical:decrement {
    background-image: linear-gradient(135deg, transparent 50%, #a8ece2 50%), linear-gradient(225deg, transparent 50%, #a8ece2 50%);
    background-size: 4px 4px;
    background-position: calc(50% - 2px) 55%, calc(50% + 2px) 55%;
  }

  ::-webkit-scrollbar-button:single-button:vertical:increment {
    background-image: linear-gradient(45deg, transparent 50%, #a8ece2 50%), linear-gradient(315deg, transparent 50%, #a8ece2 50%);
    background-size: 4px 4px;
    background-position: calc(50% - 2px) 45%, calc(50% + 2px) 45%;
  }
`;

export default function ScrollBar() {
  return <ScrollBarStyles />;
}
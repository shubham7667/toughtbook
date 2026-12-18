import { useEffect } from "react";
import { API_URL } from "../api/apiClient";


function WebSocketTest() {
  useEffect(() => {
    const websocketUrl = new URL(API_URL);
    websocketUrl.protocol = websocketUrl.protocol === "https:" ? "wss:" : "ws:";
    websocketUrl.pathname = `${websocketUrl.pathname.replace(/\/$/, "")}/ws`;
    const socket = new WebSocket(websocketUrl.toString());

    socket.onopen = () => {
      console.log("WebSocket connected");
      socket.send('hello fastapi')
    };

    return () => {
      socket.close();
    };
  }, []);

  return <div>WebSocket Test</div>;
}

export default WebSocketTest;
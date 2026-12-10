import React from "react";

export default class RoomBoundary extends React.Component {
  state = {failed:false};
  static getDerivedStateFromError() { return {failed:true}; }
  render() {
    if (this.state.failed) return <section role="alert">이 기능에 문제가 생겼어요. <button type="button" onClick={() => this.setState({failed:false})}>다시 열기</button></section>;
    return this.props.children;
  }
}

import { Component, ReactNode, ErrorInfo } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export default class ErrorBoundary extends Component<Props, State> {
  public override state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public override componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Uncaught runtime error:", error, errorInfo);
  }

  public override render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#c3c6bb] flex items-center justify-center p-6 text-[#000000] font-sans" style={{ direction: "rtl" }}>
          <div className="bg-[#b8bcb2] border-2 border-[#222222] p-8 max-w-lg w-full text-center space-y-4 shadow-lg">
            <h1 className="text-xl font-black">حدث خطأ غير متوقع في العرض</h1>
            <p className="text-xs font-bold text-[#444444]">
              {this.state.error?.message || "يرجى إعادة تحميل الصفحة لمتابعة العمل."}
            </p>
            <div className="pt-4 flex gap-3 justify-center">
              <button
                onClick={() => {
                  document.body.className = "";
                  window.location.reload();
                }}
                className="bg-[#222222] text-[#c3c6bb] hover:bg-[#000000] px-6 py-2 font-bold text-sm cursor-pointer"
              >
                إعادة تحميل الصفحة
              </button>
              <button
                onClick={() => {
                  this.setState({ hasError: false, error: null });
                }}
                className="bg-[#c3c6bb] border border-[#222222] text-[#000000] hover:bg-[#ffffff] px-6 py-2 font-bold text-sm cursor-pointer"
              >
                محاولة المتابعة
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

import SwiftUI

@main
struct TokFlowApp: App {
    var body: some Scene {
        WindowGroup {
            TokFlowHostViewControllerRepresentable()
                .ignoresSafeArea()
        }
    }
}

struct TokFlowHostViewControllerRepresentable: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> TokFlowHostViewController { TokFlowHostViewController() }
    func updateUIViewController(_ controller: TokFlowHostViewController, context: Context) {}
}

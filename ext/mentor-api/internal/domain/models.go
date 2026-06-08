package domain

type File struct {
	Path    string `json:"path"`
	Content string `json:"content"`
	Hash    string `json:"hash"`
}

type SyncRequest struct {
	ProjectID string   `json:"projectId"`
	Type      string   `json:"type"` // "full" | "delta"
	Files     []File   `json:"files"`
	Deleted   []string `json:"deleted"`
	Question  string   `json:"question"`
}

type SyncResponse struct {
	Answer string `json:"answer"`
	Error  string `json:"error,omitempty"`
}

type Message struct {
	Role    string `json:"role"`
	Content string `json:"content"`
}

type OpenRouterRequest struct {
	Model    string    `json:"model"`
	Messages []Message `json:"messages"`
}

type Choice struct {
	Message Message `json:"message"`
}

type OpenRouterResponse struct {
	Choices []Choice `json:"choices"`
}
